const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const {
  ubicaciones,
  normalizeText,
  cleanDigits,
  buildDuplicateKeys,
} = require('../validation');
const {
  applyFiltersInMemory,
  computeStats,
  buildFilterOptions,
  paginateRows,
  normalizeEstadoEntrega,
} = require('./sqliteRepository');
const { DuplicateError, AlreadyDeliveredError, NotFoundError } = require('./errors');

const execFileAsync = promisify(execFile);

const REGISTRO_HEADERS = [
  'ID_REGISTRO',
  'FECHA_REGISTRO',
  'TIPO_DOCUMENTO',
  'NUMERO_DOCUMENTO',
  'NOMBRE_COMPLETO',
  'FECHA_NACIMIENTO',
  'EDAD',
  'SEXO',
  'MUNICIPIO',
  'BARRIO_CORREGIMIENTO_VEREDA',
  'NOMBRE_ACUDIENTE',
  'TELEFONO',
  'OBSERVACIONES',
  'ESTADO_ENTREGA',
  'FECHA_ENTREGA',
  'RESPONSABLE_ENTREGA',
];

const BARRIOS_HEADERS = [
  'ID',
  'DEPARTAMENTO',
  'MUNICIPIO',
  'NOMBRE',
  'NOMBRE_NORMALIZADO',
  'FECHA_CREACION',
];

// Mapa inverso Municipio -> Departamento (priorizando Córdoba cuando un nombre existe en varios departamentos)
const municipioToDepartamento = new Map();
for (const entry of ubicaciones) {
  for (const m of entry.municipios) {
    const key = normalizeText(m);
    if (!municipioToDepartamento.has(key) || entry.departamento === 'Córdoba') {
      municipioToDepartamento.set(key, entry.departamento);
    }
  }
}

function inferDepartamento(municipio) {
  return municipioToDepartamento.get(normalizeText(municipio)) || 'Córdoba';
}

function parseRegistroRow(row, rowNumber) {
  const id = String(row[0] ?? '').trim();
  const fecha_registro = String(row[1] ?? '').trim();
  const tipo_documento = String(row[2] ?? '').trim();
  const numero_documento = cleanDigits(row[3] ?? '');
  const nombre_nino = String(row[4] ?? '').trim();
  const fecha_nacimiento = String(row[5] ?? '').trim();
  const edadRaw = row[6];
  const edad = edadRaw === '' || edadRaw === undefined || edadRaw === null ? 0 : Number(edadRaw);
  const sexo = String(row[7] ?? '').trim();
  const municipio = String(row[8] ?? '').trim();
  const barrio_vereda = String(row[9] ?? '').trim();
  const nombre_acudiente = String(row[10] ?? '').trim();
  const telefono = cleanDigits(row[11] ?? '');
  const observaciones = String(row[12] ?? '').trim();
  const estado_entrega = normalizeEstadoEntrega(row[13]);
  const fecha_entrega = String(row[14] ?? '').trim();
  const responsable_entrega = String(row[15] ?? '').trim();

  if (!id && !nombre_nino) return null;

  return {
    rowNumber,
    id,
    fecha_registro,
    fecha_actualizacion: fecha_registro,
    tipo_documento,
    numero_documento,
    nombre_nino,
    fecha_nacimiento,
    edad: Number.isFinite(edad) ? edad : 0,
    sexo,
    departamento: inferDepartamento(municipio),
    municipio,
    barrio_vereda,
    nombre_acudiente,
    telefono,
    observaciones,
    estado_entrega,
    fecha_entrega,
    responsable_entrega,
    autorizacion_datos: true,
  };
}

function stripInternalFields(record) {
  if (!record) return null;
  const { rowNumber, ...pub } = record;
  return pub;
}

function toSheetRow(record) {
  return [
    record.id,
    record.fecha_registro,
    record.tipo_documento,
    `'${record.numero_documento}`,
    record.nombre_nino,
    record.fecha_nacimiento ? `'${record.fecha_nacimiento}` : '',
    record.edad,
    record.sexo,
    record.municipio,
    record.barrio_vereda,
    record.nombre_acudiente,
    `'${record.telefono}`,
    record.observaciones || '',
    normalizeEstadoEntrega(record.estado_entrega),
    record.fecha_entrega ? `'${record.fecha_entrega}` : '',
    record.responsable_entrega || '',
  ];
}

function checkDuplicates(existingRows, data, excludeId = null) {
  for (const row of existingRows) {
    if (excludeId && row.id === excludeId) continue;

    const existingKeys = buildDuplicateKeys(row);
    if (existingKeys.clave_duplicado_doc === data.clave_duplicado_doc) {
      throw new DuplicateError(
        `Ya existe un niño registrado con el documento ${data.tipo_documento} ${data.numero_documento}.`
      );
    }
    if (
      existingKeys.clave_duplicado_tel === data.clave_duplicado_tel ||
      existingKeys.clave_duplicado_acu === data.clave_duplicado_acu
    ) {
      throw new DuplicateError(
        `Ya existe un registro para "${data.nombre_nino}" con el mismo acudiente o número de contacto.`
      );
    }
  }
}

/**
 * Transporte 1: Google Apps Script Web App segura (API_SECRET solo en servidor).
 */
function createAppsScriptTransport({ url, secret, timeoutMs = 15000 }) {
  async function invoke(body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...body, secret }),
        signal: controller.signal,
      });
      const json = await res.json();
      if (!json || json.ok === false) {
        const err = new Error((json && json.error) || 'Error comunicándose con Google Sheets.');
        err.status = (json && json.status) || 502;
        if (json && json.code === 'ALREADY_DELIVERED') {
          throw new AlreadyDeliveredError(err.message, json.existingEntrega || null);
        }
        if (err.status === 409) throw new DuplicateError(err.message);
        if (err.status === 404) throw new NotFoundError(err.message);
        throw err;
      }
      return json;
    } catch (err) {
      if (
        err instanceof DuplicateError ||
        err instanceof AlreadyDeliveredError ||
        err instanceof NotFoundError
      ) {
        throw err;
      }
      if (err.name === 'AbortError') {
        const e = new Error('Tiempo de espera agotado al conectar con Google Sheets.');
        e.status = 504;
        throw e;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  return { kind: 'apps-script', invoke };
}

/**
 * Transporte 2: Google Sheets API v4 directa mediante cuenta de servicio (RS256 JWT).
 */
function createServiceAccountTransport({ spreadsheetId, email, privateKey }) {
  let cachedToken = { value: null, expiresAt: 0 };

  async function getAccessToken() {
    if (cachedToken.value && Date.now() < cachedToken.expiresAt - 60000) {
      return cachedToken.value;
    }
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(
      JSON.stringify({
        iss: email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      })
    ).toString('base64url');
    const signInput = `${header}.${claim}`;
    const signature = crypto
      .sign('RSA-SHA256', Buffer.from(signInput), privateKey.replace(/\\n/g, '\n'))
      .toString('base64url');

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${signInput}.${signature}`,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error('No fue posible autenticar con Google Sheets API.');
    }
    cachedToken = {
      value: data.access_token,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    };
    return cachedToken.value;
  }

  async function apiFetch(subPath, options = {}) {
    const token = await getAccessToken();
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}${subPath}`,
      {
        ...options,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      }
    );
    const json = await res.json();
    if (!res.ok) {
      throw new Error(
        (json && json.error && json.error.message) || 'Error operando con Google Sheets API.'
      );
    }
    return json;
  }

  async function getSheetIdMap() {
    const meta = await apiFetch('?fields=sheets.properties(sheetId,title)');
    const map = new Map();
    for (const s of meta.sheets || []) {
      map.set(s.properties.title, s.properties.sheetId);
    }
    return map;
  }

  return {
    kind: 'service-account',

    async readRange(range) {
      const json = await apiFetch(`/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`);
      return Array.isArray(json.values) ? json.values : [];
    },

    async appendRow(tabName, row) {
      await apiFetch(
        `/values/${encodeURIComponent(`${tabName}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          body: JSON.stringify({ values: [row] }),
        }
      );
    },

    async writeRow(range, row) {
      await apiFetch(`/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        body: JSON.stringify({ values: [row] }),
      });
    },

    async deleteRow(tabName, rowNumber) {
      const ids = await getSheetIdMap();
      const sheetId = ids.get(tabName);
      if (sheetId === undefined) throw new Error(`No existe la pestaña ${tabName}.`);
      await apiFetch(':batchUpdate', {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId,
                  dimension: 'ROWS',
                  startIndex: rowNumber - 1,
                  endIndex: rowNumber,
                },
              },
            },
          ],
        }),
      });
    },

    async ensureTab(tabName, headers) {
      const ids = await getSheetIdMap();
      if (!ids.has(tabName)) {
        await apiFetch(':batchUpdate', {
          method: 'POST',
          body: JSON.stringify({
            requests: [{ addSheet: { properties: { title: tabName } } }],
          }),
        });
        await this.writeRow(`${tabName}!A1`, headers);
      } else {
        const existing = await this.readRange(`${tabName}!A1:P1`);
        if (existing.length === 0) {
          await this.writeRow(`${tabName}!A1`, headers);
        } else if (tabName === 'REGISTRO_NAVIDAD' && existing[0].length < headers.length) {
          await this.writeRow(`${tabName}!N1:P1`, headers.slice(13));
        }
      }
    },
  };
}

/**
 * Transporte 3: CLI oficial `gsheets` conectada por OAuth en este entorno.
 */
function createCliTransport({ spreadsheetId }) {
  async function runGsheets(args) {
    try {
      const { stdout } = await execFileAsync('gsheets', args, {
        timeout: 20000,
        maxBuffer: 10 * 1024 * 1024,
      });
      return stdout;
    } catch (err) {
      const detail = (err.stderr || err.stdout || err.message || '').trim();
      const e = new Error(`Error al comunicar con Google Sheets: ${detail}`);
      e.status = 502;
      throw e;
    }
  }

  async function runBatchOps(ops) {
    const tmpFile = path.join(os.tmpdir(), `gsheets-op-${crypto.randomUUID()}.json`);
    fs.writeFileSync(tmpFile, JSON.stringify(ops), 'utf8');
    try {
      await runGsheets(['mutate', 'batch', spreadsheetId, '-f', tmpFile]);
    } finally {
      fs.rmSync(tmpFile, { force: true });
    }
  }

  return {
    kind: 'gsheets-cli',

    async readRange(range) {
      const stdout = await runGsheets(['readonly', 'read', spreadsheetId, range, '--json']);
      const trimmed = stdout.trim();
      if (!trimmed || trimmed === 'null') return [];
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    },

    async appendRow(tabName, row) {
      await runBatchOps([{ op: 'append', range: `${tabName}!A1`, data: [row] }]);
    },

    async writeRow(range, row) {
      await runBatchOps([{ op: 'write', range, data: [row] }]);
    },

    async deleteRow(tabName, rowNumber) {
      await runGsheets([
        'mutate',
        'delete-rows',
        spreadsheetId,
        '--range',
        `${tabName}!${rowNumber}:${rowNumber}`,
      ]);
    },

    async ensureTab(tabName, headers) {
      const stdout = await runGsheets(['readonly', 'list-sheets', spreadsheetId, '--json']);
      const sheets = JSON.parse(stdout || '[]');
      const exists = sheets.some((s) => s.title === tabName);
      if (!exists) {
        await runGsheets(['mutate', 'add-sheet', spreadsheetId, '--title', tabName]);
        await this.writeRow(`${tabName}!A1`, headers);
      } else {
        const existing = await this.readRange(`${tabName}!A1:P1`);
        if (existing.length === 0) {
          await this.writeRow(`${tabName}!A1`, headers);
        } else if (headers.length === 16 && existing[0].length < 16) {
          await this.writeRow(`${tabName}!N1:P1`, headers.slice(13));
        }
      }
    },
  };
}

/**
 * Repositorio principal conectado a Google Sheets (pestaña `REGISTRO_NAVIDAD`, 16 columnas).
 */
function createGoogleSheetsRepository(options = {}) {
  const spreadsheetId = options.spreadsheetId;
  const tabName = options.tabName || 'REGISTRO_NAVIDAD';
  const barriosTabName = options.barriosTabName || 'BARRIOS_CONFIG';

  let transport;
  if (options.transport) {
    transport = options.transport;
  } else if (options.appsScriptUrl && options.appsScriptSecret) {
    transport = createAppsScriptTransport({
      url: options.appsScriptUrl,
      secret: options.appsScriptSecret,
    });
  } else if (options.serviceAccountEmail && options.serviceAccountPrivateKey) {
    transport = createServiceAccountTransport({
      spreadsheetId,
      email: options.serviceAccountEmail,
      privateKey: options.serviceAccountPrivateKey,
    });
  } else {
    transport = createCliTransport({ spreadsheetId });
  }

  // Cola de bloqueo en servidor (análogo a LockService) para evitar escrituras simultáneas conflictivas
  let lockChain = Promise.resolve();
  function withLock(fn) {
    const next = lockChain.then(fn, fn);
    lockChain = next.catch(() => {});
    return next;
  }

  let initialized = false;
  async function ensureInitialized() {
    if (initialized || transport.kind === 'apps-script') return;
    await transport.ensureTab(tabName, REGISTRO_HEADERS);
    await transport.ensureTab(barriosTabName, BARRIOS_HEADERS);
    initialized = true;
  }

  async function readAllRegistros() {
    if (transport.kind === 'apps-script') {
      const res = await transport.invoke({ action: 'list' });
      return (res.registros || []).map((r) => ({
        ...r,
        departamento: r.departamento || inferDepartamento(r.municipio),
        fecha_actualizacion: r.fecha_registro,
        estado_entrega: normalizeEstadoEntrega(r.estado_entrega),
        fecha_entrega: r.fecha_entrega || '',
        responsable_entrega: r.responsable_entrega || '',
        autorizacion_datos: true,
      }));
    }
    await ensureInitialized();
    const rawRows = await transport.readRange(`${tabName}!A2:P`);
    const parsed = [];
    for (let i = 0; i < rawRows.length; i += 1) {
      const item = parseRegistroRow(rawRows[i], i + 2);
      if (item) parsed.push(item);
    }
    return parsed;
  }

  async function readAllBarrios() {
    if (transport.kind === 'apps-script') return [];
    await ensureInitialized();
    const rawRows = await transport.readRange(`${barriosTabName}!A2:F`);
    const result = [];
    for (let i = 0; i < rawRows.length; i += 1) {
      const r = rawRows[i];
      if (!r || !r[0] || !r[3]) continue;
      result.push({
        rowNumber: i + 2,
        id: String(r[0]).trim(),
        departamento: String(r[1] || '').trim(),
        municipio: String(r[2] || '').trim(),
        nombre: String(r[3]).trim(),
        nombre_normalizado: String(r[4] || normalizeText(r[3])).trim(),
        fecha_creacion: String(r[5] || '').trim(),
      });
    }
    return result.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  return {
    provider: 'google-sheets',
    spreadsheetId,
    tabName,

    async listNinos(filters = {}) {
      const all = (await readAllRegistros()).map(stripInternalFields);
      return applyFiltersInMemory(all, filters);
    },

    async queryDashboard(filters = {}, pagination = {}) {
      const all = (await readAllRegistros()).map(stripInternalFields);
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
      const all = await readAllRegistros();
      const found = all.find((r) => r.id === id);
      return stripInternalFields(found || null);
    },

    async findByDocumento(numeroDocumento) {
      const clean = String(numeroDocumento || '').replace(/\D+/g, '');
      if (!clean) return null;
      const all = await readAllRegistros();
      const found = all.find(
        (r) => String(r.numero_documento || '').replace(/\D+/g, '') === clean
      );
      return stripInternalFields(found || null);
    },

    async createNino(data) {
      return withLock(async () => {
        if (transport.kind === 'apps-script') {
          const res = await transport.invoke({ action: 'create', data });
          return {
            ...res.record,
            departamento: data.departamento || inferDepartamento(res.record.municipio),
            estado_entrega: normalizeEstadoEntrega(res.record.estado_entrega),
            fecha_entrega: res.record.fecha_entrega || '',
            responsable_entrega: res.record.responsable_entrega || '',
            autorizacion_datos: true,
          };
        }

        const existing = await readAllRegistros();
        checkDuplicates(existing, data, null);

        const now = new Date().toISOString();
        const record = {
          id: crypto.randomUUID(),
          fecha_registro: now,
          fecha_actualizacion: now,
          tipo_documento: data.tipo_documento,
          numero_documento: data.numero_documento,
          nombre_nino: data.nombre_nino,
          fecha_nacimiento: data.fecha_nacimiento || '',
          edad: data.edad,
          sexo: data.sexo,
          departamento: data.departamento || inferDepartamento(data.municipio),
          municipio: data.municipio,
          barrio_vereda: data.barrio_vereda,
          nombre_acudiente: data.nombre_acudiente,
          telefono: data.telefono,
          observaciones: data.observaciones || '',
          estado_entrega: 'Pendiente',
          fecha_entrega: '',
          responsable_entrega: '',
          autorizacion_datos: true,
        };

        await transport.appendRow(tabName, toSheetRow(record));
        return record;
      });
    },

    async updateNino(id, data) {
      return withLock(async () => {
        if (transport.kind === 'apps-script') {
          const res = await transport.invoke({ action: 'update', id, data });
          return {
            ...res.record,
            departamento: data.departamento || inferDepartamento(res.record.municipio),
            estado_entrega: normalizeEstadoEntrega(res.record.estado_entrega),
            fecha_entrega: res.record.fecha_entrega || '',
            responsable_entrega: res.record.responsable_entrega || '',
            autorizacion_datos: true,
          };
        }

        const existing = await readAllRegistros();
        const current = existing.find((r) => r.id === id);
        if (!current) {
          throw new NotFoundError('No se encontró el registro del niño que intenta editar.');
        }

        checkDuplicates(existing, data, id);

        const updated = {
          id: current.id,
          fecha_registro: current.fecha_registro,
          fecha_actualizacion: new Date().toISOString(),
          tipo_documento: data.tipo_documento,
          numero_documento: data.numero_documento,
          nombre_nino: data.nombre_nino,
          fecha_nacimiento: data.fecha_nacimiento || '',
          edad: data.edad,
          sexo: data.sexo,
          departamento: data.departamento || inferDepartamento(data.municipio),
          municipio: data.municipio,
          barrio_vereda: data.barrio_vereda,
          nombre_acudiente: data.nombre_acudiente,
          telefono: data.telefono,
          observaciones: data.observaciones || '',
          estado_entrega: current.estado_entrega,
          fecha_entrega: current.fecha_entrega,
          responsable_entrega: current.responsable_entrega,
          autorizacion_datos: true,
        };

        await transport.writeRow(
          `${tabName}!A${current.rowNumber}:P${current.rowNumber}`,
          toSheetRow(updated)
        );
        return updated;
      });
    },

    async updateEntrega(id, { estado_entrega, responsable_entrega = '', confirmar_cambio = false }) {
      return withLock(async () => {
        if (transport.kind === 'apps-script') {
          const res = await transport.invoke({
            action: 'deliver',
            id,
            estado_entrega,
            responsable_entrega,
            confirmar_cambio,
          });
          return {
            ...res.record,
            departamento: inferDepartamento(res.record.municipio),
            estado_entrega: normalizeEstadoEntrega(res.record.estado_entrega),
            fecha_entrega: res.record.fecha_entrega || '',
            responsable_entrega: res.record.responsable_entrega || '',
            autorizacion_datos: true,
          };
        }

        const existing = await readAllRegistros();
        const current = existing.find((r) => r.id === id);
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
        const updated = {
          ...stripInternalFields(current),
          fecha_actualizacion: now,
          estado_entrega: nextEstado,
          fecha_entrega: nextEstado === 'Entregado' ? now : '',
          responsable_entrega: nextEstado === 'Entregado' ? responsable_entrega : '',
        };

        await transport.writeRow(
          `${tabName}!A${current.rowNumber}:P${current.rowNumber}`,
          toSheetRow(updated)
        );
        return updated;
      });
    },

    async deleteNino(id) {
      return withLock(async () => {
        if (transport.kind === 'apps-script') {
          const res = await transport.invoke({ action: 'delete', id });
          return res.deleted;
        }

        const existing = await readAllRegistros();
        const current = existing.find((r) => r.id === id);
        if (!current) {
          throw new NotFoundError('No se encontró el registro del niño que intenta eliminar.');
        }

        await transport.deleteRow(tabName, current.rowNumber);
        return stripInternalFields(current);
      });
    },

    async getStats() {
      const rows = await readAllRegistros();
      return computeStats(rows);
    },

    async getFilterOptions() {
      const rows = await readAllRegistros();
      return buildFilterOptions(rows);
    },

    async listBarrios({ departamento = '', municipio = '' } = {}) {
      const all = await readAllBarrios();
      const cleaned = all.map(({ rowNumber, nombre_normalizado, ...pub }) => pub);
      if (!departamento && !municipio) return cleaned;

      return cleaned.filter((item) => {
        const isGlobal = !item.departamento && !item.municipio;
        const matchesDeptoOnly = item.departamento === departamento && !item.municipio;
        const matchesExact = item.departamento === departamento && item.municipio === municipio;
        return isGlobal || matchesDeptoOnly || matchesExact;
      });
    },

    async createBarrio(data) {
      return withLock(async () => {
        const all = await readAllBarrios();
        const dup = all.find(
          (b) =>
            b.departamento === data.departamento &&
            b.municipio === data.municipio &&
            b.nombre_normalizado === data.nombre_normalizado
        );
        if (dup) {
          throw new DuplicateError(`"${data.nombre}" ya está en la lista configurable.`);
        }

        const created = {
          id: crypto.randomUUID(),
          departamento: data.departamento,
          municipio: data.municipio,
          nombre: data.nombre,
          fecha_creacion: new Date().toISOString(),
        };
        await transport.appendRow(barriosTabName, [
          created.id,
          created.departamento,
          created.municipio,
          created.nombre,
          data.nombre_normalizado,
          created.fecha_creacion,
        ]);
        return created;
      });
    },

    async deleteBarrio(id) {
      return withLock(async () => {
        const all = await readAllBarrios();
        const found = all.find((b) => b.id === id);
        if (!found) throw new NotFoundError('No se encontró la ubicación configurada.');
        await transport.deleteRow(barriosTabName, found.rowNumber);
        return { id: found.id, nombre: found.nombre };
      });
    },

    close() {},
  };
}

module.exports = {
  REGISTRO_HEADERS,
  createGoogleSheetsRepository,
  inferDepartamento,
};
