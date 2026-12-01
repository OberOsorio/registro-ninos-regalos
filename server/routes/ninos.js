const express = require('express');
const ExcelJS = require('exceljs');
const { validateNinoInput, validateEntregaInput } = require('../validation');
const { requireAuth, getSessionFromRequest } = require('../auth');

function formatDateColombia(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
  }).format(date);
}

function extractFilters(query = {}) {
  return {
    search: query.search || '',
    edad: query.edad ?? '',
    sexo: query.sexo || '',
    departamento: query.departamento || '',
    municipio: query.municipio || '',
    barrio_vereda: query.barrio_vereda || '',
    estado_entrega: query.estado_entrega || '',
    sort: query.sort || 'recientes',
  };
}

function createNinosRouter(repo) {
  const router = express.Router();

  // Registro público de niños (solo escritura: nunca expone listado ni datos de otros niños)
  router.post('/ninos', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const validation = validateNinoInput(req.body);
      if (!validation.valid) {
        return res.status(400).json({
          error: 'Por favor complete correctamente todos los campos obligatorios.',
          errors: validation.errors,
        });
      }

      const record = await repo.createNino(validation.data);
      const isAuthenticated = Boolean(getSessionFromRequest(req));

      if (isAuthenticated) {
        const [stats, filterOptions] = await Promise.all([
          repo.getStats(),
          repo.getFilterOptions(),
        ]);
        return res.status(201).json({
          ok: true,
          record,
          stats,
          filterOptions,
          message: `¡${record.nombre_nino} ha sido registrado correctamente para recibir su regalo navideño!`,
        });
      }

      return res.status(201).json({
        ok: true,
        nombre_nino: record.nombre_nino,
        message: `¡${record.nombre_nino} ha sido registrado correctamente para recibir su regalo navideño!`,
      });
    } catch (err) {
      next(err);
    }
  });

  // Consulta pública por número de documento exacto (para permitir modificar datos desde el formulario)
  router.post('/ninos/lookup', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const numDoc = String((req.body && req.body.numero_documento) || '').replace(/\D+/g, '');
      if (!/^[0-9]{5,15}$/.test(numDoc) || typeof repo.findByDocumento !== 'function') {
        return res.json({ ok: true, found: false });
      }
      const found = await repo.findByDocumento(numDoc);
      if (!found) {
        return res.json({ ok: true, found: false });
      }
      return res.json({
        ok: true,
        found: true,
        record: {
          id: found.id,
          tipo_documento: found.tipo_documento,
          numero_documento: found.numero_documento,
          nombre_nino: found.nombre_nino,
          fecha_nacimiento: found.fecha_nacimiento,
          edad: found.edad,
          sexo: found.sexo,
          departamento: found.departamento,
          municipio: found.municipio,
          barrio_vereda: found.barrio_vereda,
          nombre_acudiente: found.nombre_acudiente,
          telefono: found.telefono,
          observaciones: found.observaciones,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Actualización pública de un registro existente (conserva estado de entrega)
  router.put('/ninos/public/:id', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const validation = validateNinoInput(req.body);
      if (!validation.valid) {
        return res.status(400).json({
          error: 'Por favor complete correctamente todos los campos obligatorios.',
          errors: validation.errors,
        });
      }
      const current = await repo.getNinoById(req.params.id);
      if (!current) {
        return res.status(404).json({ error: 'Registro no encontrado.' });
      }
      if (
        (current.fecha_nacimiento && !validation.data.fecha_nacimiento) ||
        (current.observaciones && !validation.data.observaciones)
      ) {
        return res.status(403).json({
          error:
            'No está permitido eliminar información ya registrada. Solo el administrador puede eliminar datos o registros.',
        });
      }
      const record = await repo.updateNino(req.params.id, validation.data);
      return res.json({
        ok: true,
        nombre_nino: record.nombre_nino,
        message: `Los datos de ${record.nombre_nino} fueron actualizados correctamente.`,
      });
    } catch (err) {
      next(err);
    }
  });

  // Todas las consultas, estadísticas, entrega, edición, eliminación y exportación son privadas
  router.get('/stats', requireAuth, async (req, res, next) => {
    try {
      const stats = await repo.getStats();
      res.json({ stats });
    } catch (err) {
      next(err);
    }
  });

  router.get('/ninos', requireAuth, async (req, res, next) => {
    try {
      const filters = extractFilters(req.query);
      const pagination = {
        page: Number(req.query.page) || 1,
        pageSize: Number(req.query.pageSize) || 15,
        all: req.query.all === 'true',
      };

      const data = await repo.queryDashboard(filters, pagination);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/ninos/export/excel', requireAuth, async (req, res, next) => {
    try {
      const filters = extractFilters(req.query);
      const { registros, stats } = await repo.queryDashboard(filters, { all: true });

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Registro Navideño de Niños';
      workbook.created = new Date();

      const sheet = workbook.addWorksheet('Niños Registrados', {
        views: [{ state: 'frozen', ySplit: 4 }],
      });

      sheet.mergeCells('A1:Q1');
      const titleCell = sheet.getCell('A1');
      titleCell.value = 'REGISTRO NAVIDEÑO DE NIÑOS — CONTROL DE ENTREGA DE REGALOS';
      titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
      sheet.getRow(1).height = 30;

      sheet.mergeCells('A2:Q2');
      const summaryCell = sheet.getCell('A2');
      summaryCell.value =
        `Exportado: ${formatDateColombia(new Date().toISOString())}   |   ` +
        `En este archivo: ${registros.length}   |   ` +
        `Total: ${stats.total} (0-5 años: ${stats.de0a5} · 6-12 años: ${stats.de6a12} · ` +
        `Entregados: ${stats.entregados} · Pendientes: ${stats.pendientes})`;
      summaryCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF14532D' } };
      summaryCell.alignment = { vertical: 'middle', horizontal: 'center' };
      summaryCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9E7' } };
      sheet.getRow(2).height = 22;

      sheet.addRow([]);

      const headers = [
        'N.°',
        'Tipo doc.',
        'Documento',
        'Nombre del niño',
        'Fecha nacimiento',
        'Edad',
        'Sexo',
        'Departamento',
        'Municipio',
        'Barrio, corregimiento o vereda',
        'Nombre del acudiente',
        'Teléfono',
        'Observaciones',
        'Fecha de registro',
        'Estado entrega',
        'Fecha entrega',
        'Responsable entrega',
      ];
      const headerRow = sheet.addRow(headers);
      headerRow.height = 24;
      headerRow.eachCell((cell) => {
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14532D' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFD4A017' } },
          bottom: { style: 'medium', color: { argb: 'FFD4A017' } },
          left: { style: 'thin', color: { argb: 'FF1E6B3A' } },
          right: { style: 'thin', color: { argb: 'FF1E6B3A' } },
        };
      });

      registros.forEach((nino, idx) => {
        const row = sheet.addRow([
          idx + 1,
          nino.tipo_documento || '',
          nino.numero_documento || '',
          nino.nombre_nino,
          nino.fecha_nacimiento || '',
          `${nino.edad} ${nino.edad === 1 ? 'año' : 'años'}`,
          nino.sexo,
          nino.departamento,
          nino.municipio,
          nino.barrio_vereda,
          nino.nombre_acudiente,
          nino.telefono,
          nino.observaciones || '',
          formatDateColombia(nino.fecha_registro),
          nino.estado_entrega || 'Pendiente',
          nino.fecha_entrega ? formatDateColombia(nino.fecha_entrega) : '',
          nino.responsable_entrega || '',
        ]);

        const isEven = idx % 2 === 1;
        const isDelivered = nino.estado_entrega === 'Entregado';
        row.eachCell((cell, colNum) => {
          cell.font = { name: 'Calibri', size: 10.5, color: { argb: 'FF1C2520' } };
          cell.alignment = {
            vertical: 'middle',
            horizontal: [1, 2, 5, 6, 7, 15].includes(colNum) ? 'center' : 'left',
            wrapText: true,
          };
          if (colNum === 15) {
            cell.font = {
              name: 'Calibri',
              size: 10.5,
              bold: true,
              color: { argb: isDelivered ? 'FF14532D' : 'FF9A3412' },
            };
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: isDelivered ? 'FFDCFCE7' : 'FFFEF3C7' },
            };
          } else if (isEven) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAF6F0' } };
          }
          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFEAE1D3' } },
            left: { style: 'thin', color: { argb: 'FFF0EAE0' } },
            right: { style: 'thin', color: { argb: 'FFF0EAE0' } },
          };
        });
      });

      sheet.columns = [
        { width: 7 },
        { width: 10 },
        { width: 16 },
        { width: 28 },
        { width: 16 },
        { width: 11 },
        { width: 11 },
        { width: 18 },
        { width: 18 },
        { width: 26 },
        { width: 26 },
        { width: 15 },
        { width: 26 },
        { width: 21 },
        { width: 15 },
        { width: 21 },
        { width: 22 },
      ];

      const dateSlug = new Date().toISOString().slice(0, 10);
      const filename = `Registro_Navideno_Ninos_${dateSlug}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      await workbook.xlsx.write(res);
      res.end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/ninos/:id', requireAuth, async (req, res, next) => {
    try {
      const record = await repo.getNinoById(req.params.id);
      if (!record) {
        return res.status(404).json({ error: 'No se encontró el registro solicitado.' });
      }
      res.json({ record });
    } catch (err) {
      next(err);
    }
  });

  router.put('/ninos/:id', requireAuth, async (req, res, next) => {
    try {
      const validation = validateNinoInput(req.body);
      if (!validation.valid) {
        return res.status(400).json({
          error: 'Por favor verifique los campos obligatorios antes de guardar cambios.',
          errors: validation.errors,
        });
      }

      const record = await repo.updateNino(req.params.id, validation.data);
      const { stats, filterOptions } = await repo.queryDashboard({}, { all: true });

      res.json({
        record,
        stats,
        filterOptions,
        message: `Los datos de ${record.nombre_nino} fueron actualizados correctamente.`,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/ninos/:id/entrega', requireAuth, async (req, res, next) => {
    try {
      const validation = validateEntregaInput(req.body, req.session?.user || '');
      if (!validation.valid) {
        return res.status(400).json({
          error: 'Verifique los datos de control de entrega.',
          errors: validation.errors,
        });
      }

      const record = await repo.updateEntrega(req.params.id, validation.data);
      const stats = await repo.getStats();

      const msg =
        record.estado_entrega === 'Entregado'
          ? `🎁 Regalo marcado como Entregado para ${record.nombre_nino} (responsable: ${record.responsable_entrega}).`
          : `Estado de entrega de ${record.nombre_nino} actualizado a Pendiente.`;

      res.json({
        record,
        stats,
        message: msg,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/ninos/:id', requireAuth, async (req, res, next) => {
    try {
      const deleted = await repo.deleteNino(req.params.id);
      const { stats, filterOptions } = await repo.queryDashboard({}, { all: true });

      res.json({
        deleted,
        stats,
        filterOptions,
        message: `El registro de ${deleted.nombre_nino} fue eliminado correctamente.`,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createNinosRouter };
