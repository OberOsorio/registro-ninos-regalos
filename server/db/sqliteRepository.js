const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { normalizeText } = require('../validation');
const { DuplicateError, AlreadyDeliveredError, NotFoundError } = require('./errors');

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
  'estado_entrega',
  'fecha_entrega',
  'responsable_entrega',
  'autorizacion_datos',
  'fecha_autorizacion',
  'fecha_registro',
  'fecha_actualizacion',
].join(', ');

function normalizeEstadoEntrega(value) {
  return String(value || '').trim().toLowerCase() === 'entregado' ? 'Entregado' : 'Pendiente';
}

function computeStats(rows = []) {
  let de0a5 = 0;
  let de6a12 = 0;
  let pendientes = 0;
  let entregados = 0;

  for (const r of rows) {
    const edad = Number(r.edad);
    if (edad >= 0 && edad <= 5) de0a5 += 1;
    else if (edad >= 6 && edad <= 12) de6a12 += 1;

    if (normalizeEstadoEntrega(r.estado_entrega) === 'Entregado') {
      entregados += 1;
    } else {
      pendientes += 1;
    }
  }

  const total = rows.length;
  const porcentajeEntregados = total > 0 ? Math.round((entregados / total) * 100) : 0;

  return {
    total,
    de0a5,
    de6a12,
    pendientes,
    entregados,
    porcentajeEntregados,
  };
}

function buildFilterOptions(rows = []) {
  const deptSet = new Set();
  const muniSet = new Set();
  const barrioSet = new Set();
  const munisByDeptMap = new Map();

  for (const r of rows) {
    if (r.departamento) deptSet.add(r.departamento);
    if (r.municipio) muniSet.add(r.municipio);
    if (r.barrio_vereda) barrioSet.add(r.barrio_vereda);
    if (r.departamento && r.municipio) {
      if (!munisByDeptMap.has(r.departamento)) {
        munisByDeptMap.set(r.departamento, new Set());
      }
      munisByDeptMap.get(r.departamento).add(r.municipio);
    }
  }

  const sortEs = (a, b) => a.localeCompare(b, 'es');
  const municipiosPorDepartamento = {};
  for (const [dept, set] of munisByDeptMap.entries()) {
    municipiosPorDepartamento[dept] = [...set].sort(sortEs);
  }

  return {
    departamentos: [...deptSet].sort(sortEs),
    municipios: [...muniSet].sort(sortEs),
    municipiosPorDepartamento,
    barrios: [...barrioSet].sort(sortEs),
  };
}

function applyFiltersInMemory(rows, filters = {}) {
  let result = [...rows];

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
    } else if (edadFilter === '6-12') {
      result = result.filter((r) => r.edad >= 6 && r.edad <= 12);
    } else if (edadFilter === '6-11') {
      result = result.filter((r) => r.edad >= 6 && r.edad <= 11);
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

  if (filters.estado_entrega && filters.estado_entrega.trim()) {
    const targetEstado = normalizeEstadoEntrega(filters.estado_entrega);
    result = result.filter((r) => normalizeEstadoEntrega(r.estado_entrega) === targetEstado);
  }

  const sort = String(filters.sort || 'recientes').trim();
  if (sort === 'nombre_asc') {
    result.sort((a, b) => String(a.nombre_nino || '').localeCompare(String(b.nombre_nino || ''), 'es'));
  } else if (sort === 'nombre_desc') {
    result.sort((a, b) => String(b.nombre_nino || '').localeCompare(String(a.nombre_nino || ''), 'es'));
  } else if (sort === 'edad_asc') {
    result.sort(
      (a, b) =>
        Number(a.edad) - Number(b.edad) ||
        String(a.nombre_nino || '').localeCompare(String(b.nombre_nino || ''), 'es')
    );
  } else if (sort === 'edad_desc') {
    result.sort(
      (a, b) =>
        Number(b.edad) - Number(a.edad) ||
        String(a.nombre_nino || '').localeCompare(String(b.nombre_nino || ''), 'es')
    );
  } else {
    result.sort((a, b) => String(b.fecha_registro || '').localeCompare(String(a.fecha_registro || '')));
  }

  return result;
}

function paginateRows(rows, { page = 1, pageSize = 15, all = false } = {}) {
  const totalItems = rows.length;
  if (all) {
    return {
      items: rows,
      pagination: {
        page: 1,
        pageSize: totalItems || 1,
        totalItems,
        totalPages: 1,
      },
    };
  }

  const safeSize = Math.min(100, Math.max(5, Number(pageSize) || 15));
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
  const start = (safePage - 1) * safeSize;

  return {
    items: rows.slice(start, start + safeSize),
    pagination: {
      page: safePage,
      pageSize: safeSize,
      totalItems,
      totalPages,
    },
  };
}

function hydrateRow(row) {
  if (!row) return null;
  return {
    ...row,
    autorizacion_datos: Boolean(row.autorizacion_datos),
    fecha_nacimiento: row.fecha_nacimiento || '',
    estado_entrega: normalizeEstadoEntrega(row.estado_entrega),
    fecha_entrega: row.fecha_entrega || '',
    responsable_entrega: row.responsable_entrega || '',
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
      estado_entrega TEXT NOT NULL DEFAULT 'Pendiente' CHECK (estado_entrega IN ('Pendiente', 'Entregado')),
      fecha_entrega TEXT NOT NULL DEFAULT '',
      responsable_entrega TEXT NOT NULL DEFAULT '',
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

  // Migración segura no destructiva para bases SQLite creadas previamente
  const existingCols = new Set(
    db.prepare('PRAGMA table_info(ninos_navidad)').all().map((c) => c.name)
  );
  if (!existingCols.has('estado_entrega')) {
    db.exec("ALTER TABLE ninos_navidad ADD COLUMN estado_entrega TEXT NOT NULL DEFAULT 'Pendiente';");
  }
  if (!existingCols.has('fecha_entrega')) {
    db.exec("ALTER TABLE ninos_navidad ADD COLUMN fecha_entrega TEXT NOT NULL DEFAULT '';");
  }
  if (!existingCols.has('responsable_entrega')) {
    db.exec("ALTER TABLE ninos_navidad ADD COLUMN responsable_entrega TEXT NOT NULL DEFAULT '';");
  }

  function readAllRows() {
    return db
      .prepare(`SELECT ${PUBLIC_COLUMNS} FROM ninos_navidad ORDER BY fecha_registro DESC`)
      .all()
      .map(hydrateRow);
  }

  return {
    provider: 'sqlite',

    async listNinos(filters = {}) {
      return applyFiltersInMemory(readAllRows(), filters);
    },

    async queryDashboard(filters = {}, pagination = {}) {
      const all = readAllRows();
      const filtered = applyFiltersInMemory(all, filters);
      const paged = paginateRows(filtered, pagination);
      return {
        registros: paged.items,
        totalFiltrados: filtered.length,
        pagination: paged.pagination,
        stats: computeStats(all),
        filterOptions: buildFilterOptions(all),
      };
    },

    async getNinoById(id) {
      const stmt = db.prepare(`SELECT ${PUBLIC_COLUMNS} FROM ninos_navidad WHERE id = ?`);
      return hydrateRow(stmt.get(id) || null);
    },

    async findByDocumento(numeroDocumento) {
      const clean = String(numeroDocumento || '').replace(/\D+/g, '');
      if (!clean) return null;
      const stmt = db.prepare(
        `SELECT ${PUBLIC_COLUMNS} FROM ninos_navidad WHERE numero_documento = ? LIMIT 1`
      );
      return hydrateRow(stmt.get(clean) || null);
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
            telefono, observaciones, estado_entrega, fecha_entrega, responsable_entrega,
            autorizacion_datos, fecha_autorizacion,
            clave_duplicado_doc, clave_duplicado_tel, clave_duplicado_acu,
            fecha_registro, fecha_actualizacion
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
          'Pendiente',
          '',
          '',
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
          throw new DuplicateError('Ya existe un registro duplicado para este documento o niño.');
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

    async updateEntrega(id, { estado_entrega, responsable_entrega = '', confirmar_cambio = false }) {
      const current = await this.getNinoById(id);
      if (!current) {
        throw new NotFoundError('No se encontró el registro del niño solicitado.');
      }

      if (current.estado_entrega === 'Entregado' && !confirmar_cambio) {
        throw new AlreadyDeliveredError(
          `El regalo de ${current.nombre_nino} ya fue marcado como entregado. Confirme si desea modificar o revertir la entrega.`,
          {
            estado_entrega: current.estado_entrega,
            fecha_entrega: current.fecha_entrega,
            responsable_entrega: current.responsable_entrega,
          }
        );
      }

      const now = new Date().toISOString();
      const nextEstado = normalizeEstadoEntrega(estado_entrega);
      const nextFecha = nextEstado === 'Entregado' ? now : '';
      const nextResponsable = nextEstado === 'Entregado' ? responsable_entrega : '';

      db.prepare(`
        UPDATE ninos_navidad
        SET estado_entrega = ?, fecha_entrega = ?, responsable_entrega = ?, fecha_actualizacion = ?
        WHERE id = ?
      `).run(nextEstado, nextFecha, nextResponsable, now, id);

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
      return computeStats(readAllRows());
    },

    async getFilterOptions() {
      return buildFilterOptions(readAllRows());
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

module.exports = {
  createSqliteRepository,
  applyFiltersInMemory,
  computeStats,
  buildFilterOptions,
  paginateRows,
  normalizeEstadoEntrega,
};
