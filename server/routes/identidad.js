const express = require('express');
const { validateDocumentoQuery } = require('../validation');
const { getSessionFromRequest } = require('../auth');

// Control estricto de solicitudes por IP para proteger datos de menores contra consultas masivas
const LOOKUP_WINDOW_MS = 60 * 1000; // 1 minuto
const LOOKUP_MAX_PER_WINDOW = 20;

function createIdentidadRouter(identityService) {
  const router = express.Router();
  const rateBuckets = new Map();

  function checkLookupRateLimit(ip) {
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now - bucket.start > LOOKUP_WINDOW_MS) {
      rateBuckets.set(ip, { start: now, count: 1 });
      return true;
    }
    if (bucket.count >= LOOKUP_MAX_PER_WINDOW) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  router.post('/identidad/consultar', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');

      const ip = req.ip || req.socket?.remoteAddress || 'unknown';
      if (!checkLookupRateLimit(ip)) {
        return res.status(429).json({
          status: 'unavailable',
          message: 'Servicio temporalmente no disponible. Espere un momento antes de intentar nuevamente.',
        });
      }

      const isAdmin = Boolean(getSessionFromRequest(req));
      const { autorizacion_datos } = req.body || {};

      // Exigir autorización del representante legal/acudiente (Ley 1581 de 2012)
      if (!isAdmin && autorizacion_datos !== true) {
        return res.status(403).json({
          status: 'error',
          error:
            'Debe aceptar la autorización de tratamiento de datos del acudiente (Ley 1581 de 2012) antes de consultar identidad.',
          message:
            'Acepte la autorización de tratamiento de datos (Ley 1581 de 2012) para habilitar la consulta.',
        });
      }

      const validation = validateDocumentoQuery(req.body);
      if (!validation.valid) {
        return res.status(400).json({
          status: 'error',
          error: 'Tipo o número de documento con formato inválido.',
          errors: validation.errors,
          message: 'No fue posible realizar la consulta.',
        });
      }

      const result = await identityService.consultarIdentidad(validation.data);
      return res.status(result.httpStatus).json({
        status: result.status,
        configured: result.configured,
        message: result.message,
        data: result.data,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createIdentidadRouter };
