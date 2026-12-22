/* Panel de vida — servidor local. Sin dependencias. Solo escucha en tu propio ordenador. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const TOKEN_FILE = path.join(ROOT, 'tokens.json');

/* ---- .env (claves solo en local) ---- */
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#')) process.env[m[1]] ??= m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* sin .env todavía */ }

const PORT = Number(process.env.PORT) || 3000;
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const REDIRECT = `http://localhost:${PORT}/auth/google/callback`;
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'; // SOLO LECTURA
const configured = () => Boolean(CLIENT_ID && CLIENT_SECRET);

const readTokens = () => { try { return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')); } catch { return null; } };
const writeTokens = (t) => fs.writeFileSync(TOKEN_FILE, JSON.stringify(t), { mode: 0o600 });

let pendingState = null;
let access = { token: null, exp: 0 };

async function tokenRequest(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || 'Error de Google');
  return j;
}

async function getAccessToken() {
  if (access.token && Date.now() < access.exp - 30000) return access.token;
  const saved = readTokens();
  if (!saved?.refresh_token) throw Object.assign(new Error('No conectado'), { code: 401 });
  const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: saved.refresh_token });
  access = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return access.token;
}

async function gmail(pathAndQuery) {
  const token = await getAccessToken();
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + pathAndQuery, { headers: { Authorization: 'Bearer ' + token } });
  if (r.status === 401 || r.status === 403) {
    const j = await r.json().catch(() => ({}));
    throw Object.assign(new Error(j.error?.message || 'Sin permiso'), { code: r.status });
  }
  if (!r.ok) throw new Error('Gmail respondió ' + r.status);
  return r.json();
}

/* Persona real vs. newsletter/promoción */
const BULK = /(no-?reply|noreply|newsletter|promo|promociones|marketing|ofertas|notifications?|mailer|news@|updates?@|info@)/i;
const BULK_SUBJ = /(%\s*(dto|off)|-\d+%|oferta|descuento|suscr|newsletter|webinar|cashback)/i;

async function getMails() {
  const q = 'is:unread in:inbox -category:promotions -category:social -category:updates -category:forums';
  const list = await gmail('messages?maxResults=20&q=' + encodeURIComponent(q));
  const ids = (list.messages || []).map((m) => m.id);
  const msgs = await Promise.all(ids.map((id) =>
    gmail(`messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=List-Unsubscribe&metadataHeaders=Precedence`)));
  const out = [];
  for (const m of msgs) {
    const h = Object.fromEntries((m.payload?.headers || []).map((x) => [x.name.toLowerCase(), x.value]));
    const from = h.from || '';
    const mm = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
    const addr = (mm ? mm[2] : from).trim();
    const name = (mm && mm[1].trim()) || addr.split('@')[0];
    const subject = h.subject || '(sin asunto)';
    const bulk = h['list-unsubscribe'] || /bulk|list|junk/i.test(h.precedence || '') || BULK.test(addr) || BULK_SUBJ.test(subject);
    if (bulk) continue;
    out.push({ from: name, addr, subject, ago: Math.max(1, Math.round((Date.now() - Number(m.internalDate)) / 60000)) });
  }
  return { mails: out.slice(0, 5), discarded: msgs.length - out.length };
}

/* ---- HTTP ---- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const redirect = (res, url) => { res.writeHead(302, { Location: url }); res.end(); };

const server = http.createServer(async (req, res) => {
  // Anti DNS-rebinding: solo se acepta localhost
  const host = (req.headers.host || '').split(':')[0];
  if (host !== 'localhost' && host !== '127.0.0.1') { res.writeHead(403); return res.end('Forbidden'); }
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/status') {
      return json(res, 200, { gmail: { configured: configured(), connected: Boolean(readTokens()?.refresh_token) } });
    }
    if (url.pathname === '/api/mail') {
      try { return json(res, 200, await getMails()); }
      catch (e) { return json(res, e.code === 401 || e.code === 403 ? 401 : 500, { error: e.message }); }
    }
    if (url.pathname === '/auth/google') {
      if (!configured()) return redirect(res, '/?gmail=noconfig');
      pendingState = crypto.randomBytes(16).toString('hex');
      const p = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', state: pendingState });
      return redirect(res, 'https://accounts.google.com/o/oauth2/v2/auth?' + p);
    }
    if (url.pathname === '/auth/google/callback') {
      const ok = pendingState && url.searchParams.get('state') === pendingState && url.searchParams.get('code');
      pendingState = null;
      if (!ok) return redirect(res, '/?gmail=error');
      const j = await tokenRequest({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: REDIRECT });
      if (!j.refresh_token) return redirect(res, '/?gmail=error');
      writeTokens({ refresh_token: j.refresh_token });
      access = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
      return redirect(res, '/?gmail=ok');
    }
    if (url.pathname === '/auth/google/disconnect' && req.method === 'POST') {
      try { fs.unlinkSync(TOKEN_FILE); } catch {}
      access = { token: null, exp: 0 };
      return json(res, 200, { ok: true });
    }
    // Archivos estáticos (lista blanca: nunca .env ni tokens.json)
    let rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const full = path.resolve(ROOT, rel);
    const allowed = rel === 'index.html' || rel.startsWith('css/') || rel.startsWith('js/');
    if (!allowed || !full.startsWith(ROOT + path.sep) || !MIME[path.extname(full)]) { res.writeHead(404); return res.end('No encontrado'); }
    fs.readFile(full, (err, data) => {
      if (err) { res.writeHead(404); return res.end('No encontrado'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(full)], 'Cache-Control': 'no-store' }); res.end(data);
    });
  } catch (e) { json(res, 500, { error: e.message }); }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log(`El puerto ${PORT} ya está en uso. Probablemente el panel ya está abierto: http://localhost:${PORT}`); process.exit(0); }
  throw e;
});
server.listen(PORT, '127.0.0.1', () => console.log(`Panel de vida en http://localhost:${PORT}  (Ctrl+C para cerrar)`));
