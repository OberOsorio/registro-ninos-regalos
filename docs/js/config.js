/**
 * Configuración de conexión con Google Sheets para GitHub Pages.
 *
 * OPCIÓN 1 (RECOMENDADA — 100% gratis, sin servidor externo):
 *   Despliegue google-apps-script/Code.gs en su Google Sheet y pegue aquí
 *   la URL de la Aplicación Web (terminada en /exec):
 *     APPS_SCRIPT_URL: 'https://script.google.com/macros/s/.../exec'
 *
 * OPCIÓN 2 (Backend Node.js desplegado en Render / Railway / Fly.io):
 *   Configure la URL pública HTTPS de su servidor Node.js:
 *     API_BASE_URL: 'https://registro-navideno-api.onrender.com'
 *
 * - Si la aplicación se ejecuta directamente desde el servidor Node.js
 *   (mismo dominio), deje ambos campos vacíos (`''`).
 * - NUNCA coloque contraseñas, tokens privados ni secretos aquí.
 */
window.NAVIDAD_CONFIG = Object.freeze({
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycby4_hUxTWTT9zXSydJOsAp7f346h0CQVXkY8FAB6jt0OZ9Iw7CIfQJvmR_LUuYb0xlfDg/exec',
  API_BASE_URL: '',
});
