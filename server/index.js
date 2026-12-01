const path = require('node:path');
const express = require('express');
const config = require('./config');
const { createRepository } = require('./db');
const { createAuthRouter } = require('./routes/auth');
const { createUbicacionesRouter } = require('./routes/ubicaciones');
const { createNinosRouter } = require('./routes/ninos');

function isOriginAllowed(origin) {
  if (!origin) return false;
  const clean = origin.replace(/\/+$/, '');
  if (config.corsOrigins.includes(clean)) return true;
  if (!config.isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(clean)) {
    return true;
  }
  return false;
}

function createApp(options = {}) {
  const repo = options.repo || createRepository(options.dbOptions);
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // CORS controlado para permitir conexión desde GitHub Pages hacia este backend Node.js
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    // Cabeceras de seguridad para proteger datos de menores
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.use(express.json({ limit: '250kb' }));

  // Endpoint de estado del servicio (sin datos personales)
  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      database: repo.provider,
      table: repo.tabName || 'ninos_navidad',
      columns: 16,
    });
  });

  // Rutas REST de la API
  app.use('/api/auth', createAuthRouter(repo));
  app.use('/api', createUbicacionesRouter(repo));
  app.use('/api', createNinosRouter(repo));

  // Archivos estáticos del frontend (compartidos con GitHub Pages `/docs`)
  const publicDir = path.resolve(__dirname, '../docs');
  app.use(express.static(publicDir, { index: 'index.html' }));

  app.get('/admin', (req, res) => {
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Ruta de API no encontrada.' });
    }
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  // Manejador centralizado de errores
  app.use((err, req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[Error servidor]', err);
    }
    const payload = {
      error:
        status >= 500
          ? 'No fue posible completar la conexión con Google Sheets. Intente nuevamente.'
          : err.message,
    };
    if (err.code) payload.code = err.code;
    if (err.existingEntrega) payload.existingEntrega = err.existingEntrega;
    res.status(status).json(payload);
  });

  return { app, repo };
}

if (require.main === module) {
  const { app, repo } = createApp();
  const server = app.listen(config.port, () => {
    console.log(`\n🎄 Registro Navideño de Niños activo en puerto ${config.port}`);
    console.log(
      `   Almacenamiento principal: ${
        repo.provider === 'google-sheets'
          ? `Google Sheets (${repo.spreadsheetId} · pestaña ${repo.tabName})`
          : repo.provider === 'supabase'
          ? 'Supabase PostgreSQL (tabla ninos_navidad)'
          : `SQLite local (${config.sqliteDbPath}, tabla ninos_navidad)`
      }`
    );
  });

  process.on('SIGINT', () => {
    repo.close();
    server.close(() => process.exit(0));
  });
  process.on('SIGTERM', () => {
    repo.close();
    server.close(() => process.exit(0));
  });
}

module.exports = { createApp };
