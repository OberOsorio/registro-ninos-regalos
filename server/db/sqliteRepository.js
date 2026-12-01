const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { normalizeText } = require('../validation');
const { DuplicateError, NotFoundError } = require('./errors');

const PUBLIC_COLUMNS = [
  'id',
  'tipo_documento',
  'numero_documento',
  'nombre_nino',
  'fecha_nacimiento',
  'edad',
  'sexo',
  'departamento',
  'municipio',
  'barrio_vereda',
  'nombre_acudiente',
  'telefono',
  'observaciones',
  'autorizacion_datos',
  'fecha_autorizacion',
  'fecha_registro',
  'fecha_actualizacion',
].join(', ');

function applyFiltersInMemory(rows, filters = {}) {
  let result = rows;

  if (filters.search && filters.search.trim()) {
    const q = normalizeText(filters.search);
    result = result.filter(
      (r) =>
        normalizeText(r.nombre_nino).includes(q) ||
        normalizeText(r.nombre_acudiente).includes(q) ||
        String(r.numero_documento || '').includes(q)
    );
  }

  if (filters.edad !== undefined && filters.edad !== '' && filters.edad !== null) {
    const edadFilter = String(filters.edad).trim();
    if (edadFilter === '0-5') {
      result = result.filter((r) => r.edad >= 0 && r.edad <= 5);
    } else if (edadFilter === '6-11') {
      result = result.filter((r) => r.edad >= 6 && r.edad <= 11);
    } else if (edadFilter === '12') {
      result = result.filter((r) => r.edad === 12);
    } else {
      const exact = Number(edadFilter);
      if (Number.isInteger(exact)) {
        result = result.filter((r) => r.edad === exact);
      }
    }
  }

  if (filters.sexo && filters.sexo.trim()) {
    result = result.filter((r) => r.sexo === filters.sexo.trim());
  }

  if (filters.departamento && filters.departamento.trim()) {
    result = result.filter((r) => r.departamento === filters.departamento.trim());
  }

  if (filters.municipio && filters.municipio.trim()) {
    result = result.filter((r) => r.municipio === filters.municipio.trim());
  }

  if (filters.barrio_vereda && filters.barrio_vereda.trim()) {
    const target = normalizeText(filters.barrio_vereda);
    result = result.filter((r) => normalizeText(r.barrio_vereda) === target);
  }

  return result;
}

function hydrateRow(row) {
  if (!row) return null;
  return {
    ...row,
    autorizacion_datos: Boolean(row.autorizacion_datos),
    fecha_nacimiento: row.fecha_nacimiento || '',
  };
}

function createSqliteRepository(dbPath) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS ninos_navidad (
      id TEXT PRIMARY KEY,
      tipo_documento TEXT NOT NULL CHECK (tipo_documento IN ('RC', 'TI', 'NUIP', 'PPT', 'CE', 'PAS')),
      numero_documento TEXT NOT NULL,
      nombre_nino TEXT NOT NULL,
      fecha_nacimiento TEXT NOT NULL DEFAULT '',
      edad INTEGER NOT NULL CHECK (edad >= 0 AND edad <= 12),
      sexo TEXT NOT NULL CHECK (sexo IN ('Niño', 'Niña')),
      departamento TEXT NOT NULL,
      municipio TEXT NOT NULL,
      barrio_vereda TEXT NOT NULL,
      nombre_acudiente TEXT NOT NULL,
      telefono TEXT NOT NULL,
      observaciones TEXT NOT NULL DEFAULT '',
      autorizacion_datos INTEGER NOT NULL DEFAULT 1 CHECK (autorizacion_datos = 1),
      fecha_autorizacion TEXT NOT NULL,
      clave_duplicado_doc TEXT NOT NULL UNIQUE,
      clave_duplicado_tel TEXT NOT NULL UNIQUE,
      clave_duplicado_acu TEXT NOT NULL UNIQUE,
      fecha_registro TEXT NOT NULL,
      fecha_actualizacion TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ninos_edad ON ninos_navidad (edad);
    CREATE INDEX IF NOT EXISTS idx_ninos_sexo ON ninos_navidad (sexo);
    CREATE INDEX IF NOT EXISTS idx_ninos_ubicacion ON ninos_navidad (departamento, municipio, barrio_vereda);
    CREATE INDEX IF NOT EXISTS idx_ninos_fecha ON ninos_navidad (fecha_registro DESC);

    CREATE TABLE IF NOT EXISTS barrios_config (
      id TEXT PRIMARY KEY,
      departamento TEXT NOT NULL DEFAULT '',
      municipio TEXT NOT NULL DEFAULT '',
      nombre TEXT NOT NULL,
      nombre_normalizado TEXT NOT NULL,
      fecha_creacion TEXT NOT NULL,
      UNIQUE (departamento, municipio, nombre_normalizado)
    );
  `);

  return {
    provider: 'sqlite',

    async listNinos(filters = {}) {
      const stmt = db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM ninos_navidad ORDER BY fecha_registro DESC`);
      const allRows = stmt.all().map(hydrateRow);
      return applyFiltersInMemory(allRows, filters);
    },

    async getNinoById(id) {
      const stmt = db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM ninos_navidad WHERE id = ?`);
      return hydrateRow(stmt.get(id) || null);
    },

    async createNino(data) {
      const existingDoc = db
        .prepare('SELECT id FROM ninos_navidad WHERE clave_duplicado_doc = ? LIMIT 1')
        .get(data.clave_duplicado_doc);

      if (existingDoc) {
        throw new DuplicateError(
          `Ya existe un niño registrado con el documento ${data.tipo_documento} ${data.numero_documento}.`
        );
      }

      const existing = db
        .prepare(
          'SELECT id FROM ninos_navidad WHERE clave_duplicado_tel = ? OR clave_duplicado_acu = ? LIMIT 1'
        )
        .get(data.clave_duplicado_tel, data.clave_duplicado_acu);

      if (existing) {
        throw new DuplicateError(
          `Ya existe un registro para "${data.nombre_nino}" con el mismo acudiente o número de contacto.`
        );
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();

      try {
        db.prepare(`
          INSERT INTO ninos_navidad (
            id, tipo_documento, numero_documento, nombre_nino, fecha_nacimiento,
            edad, sexo, departamento, municipio, barrio_vereda, nombre_acudiente,
            telefono, observaciones, autorizacion_datos, fecha_autorizacion,
            clave_duplicado_doc, clave_duplicado_tel, clave_duplicado_acu,
            fecha_registro, fecha_actualizacion
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          data.tipo_documento,
          data.numero_documento,
          data.nombre_nino,
          data.fecha_nacimiento || '',
          data.edad,
          data.sexo,
          data.departamento,
          data.municipio,
          data.barrio_vereda,
          data.nombre_acudiente,
          data.telefono,
          data.observaciones,
          1,
          now,
          data.clave_duplicado_doc,
          data.clave_duplicado_tel,
          data.clave_duplicado_acu,
          now,
          now
        );
      } catch (err) {
        if (String(err.message || '').includes('UNIQUE')) {
          throw new DuplicateError(
            `Ya existe un registro duplicado para este documento o niño.`
          );
        }
        throw err;
      }

      return this.getNinoById(id);
    },

    async updateNino(id, data) {
      const current = await this.getNinoById(id);
      if (!current) {
        throw new NotFoundError('No se encontró el registro del niño que intenta editar.');
      }

      const dupDoc = db
        .prepare('SELECT id FROM ninos_navidad WHERE clave_duplicado_doc = ? AND id != ? LIMIT 1')
        .get(data.clave_duplicado_doc, id);
      if (dupDoc) {
        throw new DuplicateError(
          `Otro registro ya tiene asignado el documento ${data.tipo_documento} ${data.numero_documento}.`
        );
      }

      const duplicate = db
        .prepare(
          'SELECT id FROM ninos_navidad WHERE (clave_duplicado_tel = ? OR clave_duplicado_acu = ?) AND id != ? LIMIT 1'
        )
        .get(data.clave_duplicado_tel, data.clave_duplicado_acu, id);

      if (duplicate) {
        throw new DuplicateError(
          `Otro registro ya coincide con "${data.nombre_nino}" y el mismo acudiente o número de contacto.`
        );
      }

      const now = new Date().toISOString();
      try {
        db.prepare(`
          UPDATE ninos_navidad
          SET tipo_documento = ?, numero_documento = ?, nombre_nino = ?, fecha_nacimiento = ?,
              edad = ?, sexo = ?, departamento = ?, municipio = ?, barrio_vereda = ?,
              nombre_acudiente = ?, telefono = ?, observaciones = ?,
              clave_duplicado_doc = ?, clave_duplicado_tel = ?, clave_duplicado_acu = ?,
              fecha_actualizacion = ?
          WHERE id = ?
        `).run(
          data.tipo_documento,
          data.numero_documento,
          data.nombre_nino,
          data.fecha_nacimiento || '',
          data.edad,
          data.sexo,
          data.departamento,
          data.municipio,
          data.barrio_vereda,
          data.nombre_acudiente,
          data.telefono,
          data.observaciones,
          data.clave_duplicado_doc,
          data.clave_duplicado_tel,
          data.clave_duplicado_acu,
          now,
          id
        );
      } catch (err) {
        if (String(err.message || '').includes('UNIQUE')) {
          throw new DuplicateError(
            'Otro registro ya coincide con este documento o con el mismo niño y acudiente.'
          );
        }
        throw err;
      }

      return this.getNinoById(id);
    },

    async deleteNino(id) {
      const current = await this.getNinoById(id);
      if (!current) {
        throw new NotFoundError('No se encontró el registro del niño que intenta eliminar.');
      }
      db.prepare('DELETE FROM ninos_navidad WHERE id = ?').run(id);
      return current;
    },

    async getStats() {
      const row = db
        .prepare(`
          SELECT
            COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN edad BETWEEN 0 AND 5 THEN 1 ELSE 0 END), 0) AS de0a5,
            COALESCE(SUM(CASE WHEN edad BETWEEN 6 AND 11 THEN 1 ELSE 0 END), 0) AS de6a11,
            COALESCE(SUM(CASE WHEN edad = 12 THEN 1 ELSE 0 END), 0) AS de12
          FROM ninos_navidad
        `)
        .get();

      return {
        total: Number(row?.total || 0),
        de0a5: Number(row?.de0a5 || 0),
        de6a11: Number(row?.de6a11 || 0),
        de12: Number(row?.de12 || 0),
      };
    },

    async getFilterOptions() {
      const rows = db
        .prepare('SELECT DISTINCT departamento, municipio, barrio_vereda FROM ninos_navidad')
        .all();

      const departamentos = [...new Set(rows.map((r) => r.departamento))].sort((a, b) =>
        a.localeCompare(b, 'es')
      );
      const municipios = [...new Set(rows.map((r) => r.municipio))].sort((a, b) =>
        a.localeCompare(b, 'es')
      );
      const barrios = [...new Set(rows.map((r) => r.barrio_vereda))].sort((a, b) =>
        a.localeCompare(b, 'es')
      );

      return { departamentos, municipios, barrios };
    },

    async listBarrios({ departamento = '', municipio = '' } = {}) {
      const all = db
        .prepare(
          'SELECT id, departamento, municipio, nombre, fecha_creacion FROM barrios_config ORDER BY nombre ASC'
        )
        .all();

      if (!departamento && !municipio) {
        return all;
      }

      return all.filter((item) => {
        const isGlobal = !item.departamento && !item.municipio;
        const matchesDeptoOnly = item.departamento === departamento && !item.municipio;
        const matchesExact = item.departamento === departamento && item.municipio === municipio;
        return isGlobal || matchesDeptoOnly || matchesExact;
      });
    },

    async createBarrio(data) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      try {
        db.prepare(`
          INSERT INTO barrios_config (id, departamento, municipio, nombre, nombre_normalizado, fecha_creacion)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(id, data.departamento, data.municipio, data.nombre, data.nombre_normalizado, now);
      } catch (err) {
        if (String(err.message || '').includes('UNIQUE')) {
          throw new DuplicateError(`"${data.nombre}" ya está en la lista configurable.`);
        }
        throw err;
      }
      return db
        .prepare('SELECT id, departamento, municipio, nombre, fecha_creacion FROM barrios_config WHERE id = ?')
        .get(id);
    },

    async deleteBarrio(id) {
      const existing = db
        .prepare('SELECT id, nombre FROM barrios_config WHERE id = ?')
        .get(id);
      if (!existing) {
        throw new NotFoundError('No se encontró la ubicación configurada.');
      }
      db.prepare('DELETE FROM barrios_config WHERE id = ?').run(id);
      return existing;
    },

    close() {
      db.close();
    },
  };
}

module.exports = { createSqliteRepository, applyFiltersInMemory };
