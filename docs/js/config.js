/**
 * Configuración de conexión al backend Node.js conectado a Google Sheets.
 *
 * - Cuando la aplicación se ejecuta directamente desde el servidor Node.js
 *   (mismo dominio), deje `API_BASE_URL` vacío (`''`).
 * - Cuando se publica el frontend estático en GitHub Pages
 *   (https://oberosorio.github.io/registro-ninos-regalos/), configure aquí
 *   la URL pública HTTPS de su servidor Node.js desplegado (por ejemplo en
 *   Render, Railway o Fly.io):
 *     API_BASE_URL: 'https://registro-navideno-api.onrender.com'
 *
 * NUNCA coloque contraseñas, tokens privados ni secretos de Google Sheets aquí.
 */
window.NAVIDAD_CONFIG = Object.freeze({
  API_BASE_URL: '',
});
