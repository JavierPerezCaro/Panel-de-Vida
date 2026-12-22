/* Panel de vida — Fase 1 (datos de ejemplo). Todo se guarda en localStorage de cada navegador. */
(function () {
  'use strict';

  const KEY_CFG = 'panelvida.config.v1';
  const KEY_TASKS = 'panelvida.tasks.v1';
  const KEY_LINKS = 'panelvida.links.v1';
  const KEY_THEME = 'panelvida.theme';

  const $ = (id) => document.getElementById(id);
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Opciones del asistente ---------- */
  const CAL = { google: ['Google Calendar', 'https://calendar.google.com', '📅'], outlook: ['Outlook Calendar', 'https://outlook.live.com/calendar', '📅'], apple: ['Calendario de Apple', 'https://www.icloud.com/calendar', '📅'] };
  const MAIL = { gmail: ['Gmail', 'https://mail.google.com', '✉️'], outlook: ['Outlook', 'https://outlook.live.com/mail', '✉️'] };
  const TASK = { todoist: ['Todoist', 'https://app.todoist.com', '✅'], notion: ['Notion', 'https://www.notion.so', '📝'], googletasks: ['Google Tasks', 'https://tasks.google.com/embed/?origin=https://calendar.google.com', '✅'], none: null };

  /* ---------- Datos de ejemplo ---------- */
  function sampleEvents() {
    const d = new Date(); d.setSeconds(0, 0);
    const at = (h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
    return [
      { title: 'Reunión de equipo', start: at(9, 30), mins: 30, where: 'Videollamada' },
      { title: 'Revisión de proyecto con Marta', start: at(11, 0), mins: 60, where: 'Sala 2' },
      { title: 'Comida con Carlos', start: at(14, 0), mins: 90, where: 'Restaurante La Plaza' },
      { title: 'Llamada con cliente', start: at(17, 0), mins: 45, where: 'Teléfono' },
      { title: 'Gimnasio', start: at(19, 30), mins: 60, where: '' },
    ];
  }
  const SAMPLE_MAILS = [
    { from: 'Marta Ruiz', addr: 'marta.ruiz@empresa.com', subject: 'Cambios en la presentación de mañana', ago: 12 },
    { from: 'Newsletter Tech Weekly', addr: 'newsletter@techweekly.com', subject: 'Las 10 herramientas de la semana', ago: 25 },
    { from: 'Carlos Méndez', addr: 'carlos.mendez@gmail.com', subject: '¿Confirmamos la comida de hoy?', ago: 40 },
    { from: 'Ofertas Tienda', addr: 'no-reply@tienda.com', subject: '-40% solo hoy en todo el catálogo', ago: 55 },
    { from: 'Laura Gómez', addr: 'laura.gomez@cliente.es', subject: 'Presupuesto: te adjunto las dudas', ago: 90 },
    { from: 'Papá', addr: 'papa.familia@hotmail.com', subject: 'Llámame cuando puedas', ago: 140 },
    { from: 'Banco Digital', addr: 'promociones@bancodigital.com', subject: 'Tu nueva tarjeta con cashback', ago: 200 },
    { from: 'Andrés Salas', addr: 'andres@estudio.io', subject: 'Reunión del jueves: ¿mover a las 12?', ago: 260 },
    { from: 'Ana Torres', addr: 'ana.torres@empresa.com', subject: 'Contrato firmado, gracias', ago: 380 },
  ];
  const SAMPLE_TASKS = ['Preparar la presentación de mañana', 'Responder a Laura sobre el presupuesto', 'Pagar la factura de internet', 'Comprar regalo de cumpleaños', 'Llamar al dentista'];

  /* Heurística: persona real vs. newsletter/promoción. Se reutilizará con los correos reales. */
  const BULK = /(no-?reply|noreply|newsletter|promo|promociones|marketing|ofertas|notifications?|mailer|info@|news@|updates?@)/i;
  const BULK_SUBJ = /(%\s*(dto|off)|-\d+%|oferta|descuento|suscr|newsletter|semana|webinar|cashback)/i;
  const isImportant = (m) => !BULK.test(m.addr) && !BULK_SUBJ.test(m.subject);

  /* ---------- Estado ---------- */
  let cfg = load(KEY_CFG, null);
  let tasks = load(KEY_TASKS, null);
  if (!tasks) { tasks = SAMPLE_TASKS.map((t, i) => ({ id: 's' + i, title: t, done: false })); save(KEY_TASKS, tasks); }
  let customLinks = load(KEY_LINKS, []);
  let server = null;      // estado del servidor local (null = abierto sin servidor)
  let liveMails = null;   // {mails, discarded} cuando Gmail está conectado
  let mailError = '';

  /* ---------- Utilidades de fecha ---------- */
  const fmtTime = (d) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const fmtDur = (m) => (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min');
  const fmtAgo = (m) => (m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h');
  const colorFor = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 55% 48%)`; };

  /* ---------- Render ---------- */
  function render() {
    const name = cfg.name;
    const hr = new Date().getHours();
    const saludo = hr < 6 ? 'Buenas noches' : hr < 13 ? 'Buenos días' : hr < 20 ? 'Buenas tardes' : 'Buenas noches';
    $('greeting').textContent = `${saludo}, ${name}`;
    $('date').textContent = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    document.body.classList.toggle('mobile', cfg.device === 'mobile');

    const events = sampleEvents();
    const mails = liveMails ? liveMails.mails : SAMPLE_MAILS.filter(isImportant).slice(0, 5);
    const discarded = liveMails ? liveMails.discarded : SAMPLE_MAILS.length - SAMPLE_MAILS.filter(isImportant).length;
    const pending = tasks.filter((t) => !t.done);
    const now = new Date();

    // Resumen
    const next = events.find((e) => new Date(e.start.getTime() + e.mins * 60000) > now);
    const start = pending[0] ? `«${pending[0].title}»` : next ? `«${next.title}»` : 'disfrutar del día';
    const pl = (n, s, p) => `<strong>${n}</strong> ${n === 1 ? s : p}`;
    $('summary').innerHTML = `Hoy tienes ${pl(events.length, 'reunión', 'reuniones')}, ${pl(mails.length, 'correo importante', 'correos importantes')} y ${pl(pending.length, 'tarea', 'tareas')}. Empieza por ${esc(start)}.`;

    // Contadores
    $('counters').innerHTML = [[events.length, 'Eventos de hoy'], [mails.length, 'Correos importantes sin leer'], [pending.length, 'Tareas pendientes']]
      .map(([n, l]) => `<div class="counter"><div class="n">${n}</div><div class="l">${l}</div></div>`).join('');

    // Rutina
    $('events').innerHTML = events.map((e) => {
      const end = new Date(e.start.getTime() + e.mins * 60000);
      const cls = end <= now ? 'past' : e.start <= now ? 'now' : '';
      return `<li class="${cls}"><div class="time">${fmtTime(e.start)}</div><div class="body"><div>${esc(e.title)}${cls === 'now' ? '<span class="tag">Ahora</span>' : ''}</div><div class="dur">${fmtDur(e.mins)}${e.where ? ' · ' + esc(e.where) : ''}</div></div></li>`;
    }).join('');

    // Correos
    $('mails').innerHTML = mails.map((m) =>
      `<li><div class="avatar" style="background:${colorFor(m.from)}">${esc(m.from[0])}</div><div><div class="from">${esc(m.from)}</div><div class="subj">${esc(m.subject)}</div></div><div class="when">${fmtAgo(m.ago)}</div></li>`).join('');
    renderMailStatus(discarded);

    renderTasks();
    renderLinks();
  }

  function renderMailStatus(discarded) {
    const note = $('mailNote');
    const gm = cfg.mail === 'gmail';
    const btn = (href, txt) => `<a class="btn-link" href="${href}">${txt}</a>`;
    $('demoBadge').textContent = liveMails ? 'Correo real de Gmail · calendario y tareas de ejemplo' : 'Datos de ejemplo · las conexiones reales llegan poco a poco';
    if (!gm) { note.textContent = `${discarded} newsletters y promociones descartadas · ${MAIL[cfg.mail][0]} (conexión aún no disponible)`; return; }
    if (liveMails) { note.innerHTML = `Gmail conectado · ${discarded} newsletters/promociones descartadas · <button type="button" class="link-btn" id="discBtn">Desconectar</button>`; $('discBtn').onclick = disconnectGmail; return; }
    if (!server) note.innerHTML = 'Ejemplo. Para conectar Gmail abre el panel con <b>Abrir Panel de vida.bat</b>.';
    else if (!server.gmail.configured) note.innerHTML = 'Ejemplo. Faltan las claves de Google: sigue <b>GUIA-GMAIL.md</b>.';
    else note.innerHTML = (mailError ? esc(mailError) + ' ' : 'Ejemplo. ') + btn('/auth/google', 'Conectar Gmail (solo lectura)');
  }
  async function disconnectGmail() { await fetch('/auth/google/disconnect', { method: 'POST' }); liveMails = null; server.gmail.connected = false; render(); }
  async function loadGmail() {
    try { server = await (await fetch('/api/status')).json(); } catch { server = null; return; }
    if (cfg.mail === 'gmail' && server.gmail.connected) {
      try {
        const r = await fetch('/api/mail'); const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Error');
        liveMails = j; mailError = '';
      } catch (e) { liveMails = null; mailError = 'No se pudo leer Gmail (' + e.message + ').'; }
    }
    render();
  }

  function renderTasks() {
    const sorted = [...tasks].sort((a, b) => a.done - b.done);
    $('tasks').innerHTML = sorted.length ? sorted.map((t) =>
      `<li class="${t.done ? 'done' : ''}" data-id="${esc(t.id)}"><input type="checkbox" ${t.done ? 'checked' : ''} aria-label="Marcar como hecha"><span class="t">${esc(t.title)}</span><button class="del" type="button" aria-label="Borrar tarea">×</button></li>`).join('')
      : '<li class="empty">Sin tareas. ¡Buen trabajo!</li>';
    const pending = tasks.filter((t) => !t.done).length;
    const c = document.querySelectorAll('.counter .n')[2];
    if (c) c.textContent = pending;
  }

  function renderLinks() {
    const l = [];
    l.push(MAIL[cfg.mail], CAL[cfg.calendar]);
    if (TASK[cfg.tasks]) l.push(TASK[cfg.tasks]);
    if (cfg.tasks !== 'notion') l.push(['Notion', 'https://www.notion.so', '📝']);
    l.push(['WhatsApp', 'https://web.whatsapp.com', '💬']);
    const base = l.map(([n, u, i]) => `<a href="${u}" target="_blank" rel="noopener noreferrer"><span class="ic">${i}</span>${esc(n)}</a>`);
    const extra = customLinks.map((c, i) => `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer"><span class="ic">🔗</span>${esc(c.name)}</a>`);
    $('links').innerHTML = base.join('') + extra.join('') + '<a href="#" id="addLink"><span class="ic">＋</span>Añadir</a>';
    $('addLink').onclick = (e) => {
      e.preventDefault();
      const name = (prompt('Nombre del acceso directo:') || '').trim();
      if (!name) return;
      let url = (prompt('Dirección web (https://…):') || '').trim();
      if (!url) return;
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      try { new URL(url); } catch { return alert('Esa dirección no es válida.'); }
      customLinks.push({ name: name.slice(0, 24), url }); save(KEY_LINKS, customLinks); renderLinks();
    };
  }

  /* ---------- Tareas ---------- */
  $('taskForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('taskInput').value.trim();
    if (!v) return;
    tasks.unshift({ id: 'u' + Date.now(), title: v, done: false });
    save(KEY_TASKS, tasks); $('taskInput').value = ''; render();
  });
  $('tasks').addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]'); if (!li) return;
    const t = tasks.find((x) => x.id === li.dataset.id); if (!t) return;
    if (e.target.matches('input[type=checkbox]')) t.done = e.target.checked;
    else if (e.target.matches('.del')) tasks = tasks.filter((x) => x !== t);
    else return;
    save(KEY_TASKS, tasks); render();
  });

  /* ---------- Tema ---------- */
  function applyTheme(t) { document.documentElement.dataset.theme = t; }
  applyTheme(localStorage.getItem(KEY_THEME) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('themeBtn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(KEY_THEME, t); applyTheme(t);
  };

  /* ---------- Tiempo (Open-Meteo, sin clave) ---------- */
  const WX = { 0: ['☀️', 'Despejado'], 1: ['🌤️', 'Casi despejado'], 2: ['⛅', 'Parcialmente nublado'], 3: ['☁️', 'Nublado'], 45: ['🌫️', 'Niebla'], 48: ['🌫️', 'Niebla'], 51: ['🌦️', 'Llovizna'], 53: ['🌦️', 'Llovizna'], 55: ['🌦️', 'Llovizna'], 61: ['🌧️', 'Lluvia'], 63: ['🌧️', 'Lluvia'], 65: ['🌧️', 'Lluvia fuerte'], 71: ['🌨️', 'Nieve'], 73: ['🌨️', 'Nieve'], 75: ['🌨️', 'Nieve'], 80: ['🌦️', 'Chubascos'], 81: ['🌧️', 'Chubascos'], 82: ['⛈️', 'Chubascos fuertes'], 95: ['⛈️', 'Tormenta'], 96: ['⛈️', 'Tormenta'], 99: ['⛈️', 'Tormenta'] };
  async function loadWeather() {
    const box = $('weather');
    box.innerHTML = `<span>${esc(cfg.city)}</span>`;
    try {
      const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cfg.city)}&count=1&language=es`)).json();
      const p = g.results && g.results[0]; if (!p) throw 0;
      const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current_weather=true&daily=temperature_2m_max,temperature_2m_min&timezone=auto`)).json();
      const [ic, tx] = WX[w.current_weather.weathercode] || ['🌡️', 'Tiempo'];
      box.innerHTML = `<span class="big">${ic}</span><span><strong>${Math.round(w.current_weather.temperature)}°</strong> ${tx} · ${esc(p.name)} <span class="muted">(${Math.round(w.daily.temperature_2m_min[0])}°/${Math.round(w.daily.temperature_2m_max[0])}°)</span></span>`;
    } catch { box.innerHTML = `<span>${esc(cfg.city)} · tiempo no disponible</span>`; }
  }

  /* ---------- Asistente ---------- */
  const STEPS = ['name', 'calendar', 'mail', 'tasks', 'device'];
  let step = 0, draft = {}, firstTime = true;

  const radios = (name, map, extra) => '<div class="opts">' + Object.entries(map).map(([k, v]) =>
    `<label class="opt"><input type="radio" name="${name}" value="${k}" ${draft[name] === k ? 'checked' : ''}> ${v}</label>`).join('') + '</div>';

  function drawStep() {
    $('dots').innerHTML = STEPS.map((_, i) => `<span class="${i <= step ? 'on' : ''}"></span>`).join('');
    const s = STEPS[step]; let h = '';
    if (s === 'name') h = `<h3>${firstTime ? '¡Bienvenido a tu Panel de vida!' : 'Ajustes'}</h3><p>Vamos a dejarlo a tu medida. Solo tarda un minuto.</p>
      <label>¿Cómo te llamas?<input type="text" id="fName" maxlength="40" value="${esc(draft.name || '')}" placeholder="Tu nombre"></label><br><br>
      <label>¿En qué ciudad vives? <span class="muted small">(para el tiempo)</span><input type="text" id="fCity" maxlength="60" value="${esc(draft.city || '')}" placeholder="Ej.: Madrid"></label><div class="err" id="err"></div>`;
    if (s === 'calendar') h = `<h3>¿Qué calendario usas?</h3><p>Aquí verás los eventos de hoy.</p>` + radios('calendar', { google: 'Google Calendar', outlook: 'Outlook', apple: 'Apple (iCloud)' });
    if (s === 'mail') h = `<h3>¿Qué correo usas?</h3><p>Te mostraré los últimos importantes sin leer.</p>` + radios('mail', { gmail: 'Gmail', outlook: 'Outlook' });
    if (s === 'tasks') h = `<h3>¿Dónde apuntas tus tareas?</h3><p>Si no usas ninguno, el panel las guarda por ti.</p>` + radios('tasks', { todoist: 'Todoist', notion: 'Notion', googletasks: 'Google Tasks', none: 'Ninguno: que las guarde el panel' });
    if (s === 'device') h = `<h3>¿Dónde lo vas a mirar más?</h3><p>Adaptaré la distribución.</p>` + radios('device', { mobile: '📱 En el móvil', desktop: '💻 En el ordenador' });
    $('wizardBody').innerHTML = h;
    $('backBtn').disabled = step === 0;
    $('nextBtn').textContent = step === STEPS.length - 1 ? (firstTime ? 'Empezar' : 'Guardar') : 'Siguiente';
    $('resetRow').hidden = firstTime;
    const f = $('fName'); if (f) f.focus();
  }

  function openWizard(first) {
    firstTime = first; step = 0;
    draft = Object.assign({ calendar: 'google', mail: 'gmail', tasks: 'none', device: 'desktop' }, cfg || {});
    $('overlay').hidden = false; drawStep();
  }
  function collect() {
    const s = STEPS[step];
    if (s === 'name') {
      const n = $('fName').value.trim(), c = $('fCity').value.trim();
      if (!n || !c) { $('err').textContent = 'Escribe tu nombre y tu ciudad para continuar.'; return false; }
      draft.name = n; draft.city = c;
    } else { const r = document.querySelector(`input[name=${s}]:checked`); if (r) draft[s] = r.value; }
    return true;
  }
  $('wizard').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!collect()) return;
    if (step < STEPS.length - 1) { step++; return drawStep(); }
    cfg = draft; save(KEY_CFG, cfg); $('overlay').hidden = true; liveMails = null; render(); loadWeather(); loadGmail();
  });
  $('backBtn').onclick = () => { collect(); if (step > 0) { step--; drawStep(); } };
  $('settingsBtn').onclick = () => openWizard(false);
  $('overlay').addEventListener('mousedown', (e) => { if (e.target === $('overlay') && cfg) $('overlay').hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cfg) $('overlay').hidden = true; });
  $('resetBtn').onclick = () => {
    if (!confirm('Se borrarán tus ajustes, tareas y accesos de este navegador. ¿Continuar?')) return;
    [KEY_CFG, KEY_TASKS, KEY_LINKS].forEach((k) => localStorage.removeItem(k)); location.reload();
  };

  /* ---------- Inicio ---------- */
  if (cfg) { render(); loadWeather(); loadGmail(); } else { $('app').style.visibility = 'visible'; openWizard(true); }
  setInterval(() => { if (cfg && $('overlay').hidden) loadGmail().then(render); }, 120000);
})();
