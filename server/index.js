const path = require('node:path');
const express = require('express');
const config = require('./config');
const { createRepository } = require('./db');
const { createIdentityService } = require('./services/identityService');
const { createAuthRouter } = require('./routes/auth');
const { createUbicacionesRouter } = require('./routes/ubicaciones');
const { createNinosRouter } = require('./routes/ninos');
const { createIdentidadRouter } = require('./routes/identidad');

function createApp(options = {}) {
  const repo = options.repo || createRepository(options.dbOptions);
  const identityService = options.identityService || createIdentityService(options.identityOptions);
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers protecting minors' data and preventing clickjacking/MIME sniffing
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.use(express.json({ limit: '250kb' }));

  // Health check endpoint (non-PII)
  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      database: repo.provider,
      table: 'ninos_navidad',
      identityLookupConfigured: identityService.isConfigured(),
    });
  });

  // API routes
  app.use('/api/auth', createAuthRouter(repo));
  app.use('/api', createUbicacionesRouter(repo));
  app.use('/api', createIdentidadRouter(identityService));
  app.use('/api', createNinosRouter(repo));

  // Static frontend assets (shared with GitHub Pages `/docs`)
  const publicDir = path.resolve(__dirname, '../docs');
  app.use(express.static(publicDir, { index: 'index.html' }));

  app.get('/admin', (req, res) => {
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  // Fallback to index.html for root/unknown non-API paths
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Ruta de API no encontrada.' });
    }
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  // Centralized error handler
  app.use((err, req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[Error servidor]', err);
    }
    res.status(status).json({
      error: status >= 500 ? 'Ocurrió un error interno en el servidor. Intente de nuevo.' : err.message,
    });
  });

  return { app, repo };
}

if (require.main === module) {
  const { app, repo } = createApp();
  const server = app.listen(config.port, () => {
    console.log(`\n🎄 Registro Navideño de Niños activo en http://localhost:${config.port}`);
    console.log(
      `   Base de datos: ${
        repo.provider === 'supabase'
          ? 'Supabase PostgreSQL (tabla ninos_navidad)'
          : `SQLite persistente local (${config.sqliteDbPath}, tabla ninos_navidad)`
      }`
    );
    if (config.usingDefaultCredentials) {
      console.log(
        `   Acceso inicial (desarrollo): usuario "${config.adminUser}" | configure ADMIN_PASSWORD en .env para producción.\n`
      );
    }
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
