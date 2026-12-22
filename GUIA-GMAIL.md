# Conectar Gmail al Panel de vida (paso a paso)

El panel solo pedirá permiso de **lectura** (`gmail.readonly`). No puede enviar, borrar ni modificar nada. Es gratis y tarda unos 10 minutos. Solo se hace una vez.

## 1. Crear un proyecto en Google Cloud
1. Entra en https://console.cloud.google.com con tu cuenta de Gmail.
2. Arriba, junto al logo de Google Cloud, pulsa el selector de proyectos → **Proyecto nuevo**.
3. Nombre: `Panel de vida` → **Crear**. Espera unos segundos y asegúrate de que queda seleccionado arriba.

## 2. Activar la API de Gmail
1. Menú ☰ → **APIs y servicios** → **Biblioteca**.
2. Busca `Gmail API` → entra → pulsa **Habilitar**.

## 3. Configurar la pantalla de consentimiento
1. Menú ☰ → **APIs y servicios** → **Pantalla de consentimiento de OAuth** (a veces aparece como "Google Auth Platform").
2. Pulsa **Comenzar**. Nombre de la aplicación: `Panel de vida`. Correo de asistencia: el tuyo.
3. Público: **Externo**. Correo de contacto: el tuyo. Acepta y pulsa **Crear**.
4. En **Público** (o "Usuarios de prueba"), pulsa **Add users / Añadir usuarios** y añade **tu propio correo de Gmail**. Si otras personas usarán el panel, cada una añade el suyo cuando cree su propio proyecto.
5. En **Acceso a los datos** (o "Permisos"), pulsa **Añadir o quitar permisos**, busca `gmail.readonly` ("Ver tus mensajes de correo electrónico y configuración") y márcalo. Guarda.

## 4. Crear las credenciales
1. **APIs y servicios** → **Credenciales** → **Crear credenciales** → **ID de cliente de OAuth**.
2. Tipo de aplicación: **Aplicación web**. Nombre: `Panel de vida`.
3. En **URI de redireccionamiento autorizados** → **Añadir URI** y pega exactamente:
   `http://localhost:3000/auth/google/callback`
4. **Crear**. Verás un **ID de cliente** y un **Secreto de cliente**. Déjalos abiertos.

## 5. Pegar las claves en el archivo `.env`
1. En la carpeta del panel, copia `.env.example` y renombra la copia a `.env` (sin `.example`).
   Si Windows no te deja ver extensiones: pestaña **Ver** → marca **Extensiones de nombre de archivo**.
2. Ábrelo con el Bloc de notas y rellena así, sin comillas ni espacios:
   ```
   GOOGLE_CLIENT_ID=pega-aquí-el-ID-de-cliente
   GOOGLE_CLIENT_SECRET=pega-aquí-el-secreto
   PORT=3000
   ```
3. Guarda. **No compartas este archivo con nadie.**

## 6. Conectar
1. Cierra el panel si estaba abierto y ábrelo con doble clic en **Abrir Panel de vida.bat** (deja la ventana negra abierta mientras lo uses).
2. En la tarjeta **Correos importantes** pulsa **Conectar Gmail (solo lectura)**.
3. Elige tu cuenta. Google dirá "Google no ha verificado esta aplicación": es normal, es tu propia app. Pulsa **Configuración avanzada** → **Ir a Panel de vida (no seguro)** → **Continuar**.
4. Vuelves al panel y ya verás tus correos reales.

## Dudas frecuentes
- **"redirect_uri_mismatch"**: la URI del paso 4.3 no es idéntica. Cópiala de nuevo, sin espacios ni `/` extra.
- **"access_denied" / 403**: no añadiste tu correo como usuario de prueba (paso 3.4).
- **Deja de funcionar a la semana**: con la app en modo "Pruebas", Google caduca el permiso a los 7 días. Basta con pulsar **Conectar Gmail** otra vez. (Para evitarlo, en la pantalla de consentimiento puedes pulsar **Publicar aplicación**.)
- **Desconectar**: botón *Desconectar* en la tarjeta de correos, o revoca el acceso en https://myaccount.google.com/permissions.
- Tu sesión queda guardada en `tokens.json`, en tu ordenador. Tampoco debe compartirse.
