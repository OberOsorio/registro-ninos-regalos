const express = require('express');
const config = require('../config');
const {
  verifyCredentials,
  getSessionFromRequest,
  setSessionCookie,
  clearSessionCookie,
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogins,
} = require('../auth');

function createAuthRouter(repo) {
  const router = express.Router();

  router.get('/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = getSessionFromRequest(req);
    if (!session) {
      return res.json({
        authenticated: false,
        provider: repo.provider,
        usingDefaultCredentials: config.usingDefaultCredentials,
      });
    }
    return res.json({
      authenticated: true,
      user: session.user,
      role: session.role,
      provider: repo.provider,
      usingDefaultCredentials: config.usingDefaultCredentials,
    });
  });

  router.post('/login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const limit = checkLoginRateLimit(ip);

    if (!limit.allowed) {
      return res.status(429).json({
        error: `Demasiados intentos fallidos. Intente nuevamente en ${Math.ceil(
          limit.retryAfterSec / 60
        )} minuto(s).`,
      });
    }

    const { usuario, clave } = req.body || {};
    if (!usuario || !clave) {
      return res.status(400).json({
        error: 'Ingrese el usuario y la contraseña de acceso.',
      });
    }

    if (!verifyCredentials(usuario, clave)) {
      recordFailedLogin(ip);
      return res.status(401).json({
        error: 'Usuario o contraseña incorrectos.',
      });
    }

    clearFailedLogins(ip);
    const session = setSessionCookie(res, String(usuario).trim());
    return res.json({
      authenticated: true,
      user: session.user,
      role: session.role,
      provider: repo.provider,
      message: '¡Bienvenido al Registro Navideño de Niños!',
    });
  });

  router.post('/logout', (req, res) => {
    clearSessionCookie(res);
    return res.json({ authenticated: false, message: 'Sesión cerrada correctamente.' });
  });

  return router;
}

module.exports = { createAuthRouter };
