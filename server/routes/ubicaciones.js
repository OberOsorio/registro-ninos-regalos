const express = require('express');
const { ubicaciones, validateBarrioInput } = require('../validation');
const { requireAuth } = require('../auth');

function createUbicacionesRouter(repo) {
  const router = express.Router();

  // Catálogos públicos (sin datos personales) necesarios para el formulario público de registro
  router.get('/ubicaciones', (req, res) => {
    res.json({ ubicaciones });
  });

  router.get('/barrios', async (req, res, next) => {
    try {
      const departamento = String(req.query.departamento || '').trim();
      const municipio = String(req.query.municipio || '').trim();
      const barrios = await repo.listBarrios({ departamento, municipio });
      res.json({ barrios });
    } catch (err) {
      next(err);
    }
  });

  // Administración de opciones configurables: solo acceso autorizado
  router.post('/barrios', requireAuth, async (req, res, next) => {
    try {
      const result = validateBarrioInput(req.body);
      if (!result.valid) {
        return res.status(400).json({ error: result.error });
      }
      const created = await repo.createBarrio(result.data);
      res.status(201).json({
        barrio: created,
        message: `"${created.nombre}" agregado a la lista configurable.`,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/barrios/:id', requireAuth, async (req, res, next) => {
    try {
      const deleted = await repo.deleteBarrio(req.params.id);
      res.json({
        deleted,
        message: `"${deleted.nombre}" eliminado de la lista configurable.`,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createUbicacionesRouter };
