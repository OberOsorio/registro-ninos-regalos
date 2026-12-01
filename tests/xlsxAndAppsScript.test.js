const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const { buildNinosXlsxBytes } = require('../docs/js/xlsxExport');

function createAppsScriptSandbox(initialProps = {}) {
  const propsStore = new Map(Object.entries(initialProps));
  const cacheStore = new Map();
  const sheets = new Map();

  function makeSheet(name) {
    const rows = [];
    const sheetObj = {
      getName: () => name,
      getLastRow: () => rows.length,
      appendRow: (row) => {
        rows.push(row.map((v) => String(v ?? '').replace(/^'/, '')));
      },
      deleteRow: (rowNumber) => {
        rows.splice(rowNumber - 1, 1);
      },
      setFrozenRows: () => {},
      getRange: (startRow, startCol, numRows, numCols) => {
        const rangeObj = {
          getDisplayValues: () => {
            const out = [];
            for (let r = 0; r < numRows; r += 1) {
              const row = rows[startRow - 1 + r] || [];
              const slice = [];
              for (let c = 0; c < numCols; c += 1) {
                slice.push(row[startCol - 1 + c] ?? '');
              }
              out.push(slice);
            }
            return out;
          },
          setValues: (matrix) => {
            for (let r = 0; r < matrix.length; r += 1) {
              const rowIdx = startRow - 1 + r;
              if (!rows[rowIdx]) rows[rowIdx] = [];
              for (let c = 0; c < matrix[r].length; c += 1) {
                rows[rowIdx][startCol - 1 + c] = String(matrix[r][c] ?? '').replace(/^'/, '');
              }
            }
            return rangeObj;
          },
          setBackground: () => rangeObj,
          setFontColor: () => rangeObj,
          setFontWeight: () => rangeObj,
          setHorizontalAlignment: () => rangeObj,
        };
        return rangeObj;
      },
      _rows: rows,
    };
    return sheetObj;
  }

  const sandbox = {
    SpreadsheetApp: {
      openById: () => ({
        getSheetByName: (name) => sheets.get(name) || null,
        insertSheet: (name) => {
          const s = makeSheet(name);
          sheets.set(name, s);
          return s;
        },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsStore.has(k) ? propsStore.get(k) : null),
        setProperty: (k, v) => propsStore.set(k, String(v)),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => cacheStore.set(k, String(v)),
        remove: (k) => cacheStore.delete(k),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {},
        releaseLock: () => {},
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (str) => ({
        _str: str,
        setMimeType() {
          return this;
        },
        getContent() {
          return this._str;
        },
      }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      newBlob: (data) => {
        const buf = Buffer.isBuffer(data)
          ? data
          : Array.isArray(data)
            ? Buffer.from(data)
            : Buffer.from(String(data), 'utf8');
        return {
          getBytes: () => Array.from(buf),
          getDataAsString: () => buf.toString('utf8'),
        };
      },
      base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64url'),
      base64DecodeWebSafe: (str) => Array.from(Buffer.from(str, 'base64url')),
      computeHmacSha256Signature: (msg, secret) =>
        Array.from(crypto.createHmac('sha256', String(secret)).update(String(msg)).digest()),
    },
  };

  const code = fs.readFileSync(
    path.join(__dirname, '..', 'google-apps-script', 'Code.gs'),
    'utf8'
  );
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  function post(payload) {
    const res = sandbox.doPost({
      postData: { contents: JSON.stringify(payload) },
    });
    return JSON.parse(res.getContent());
  }

  return { post, sheets };
}

test('Pure-JS xlsxExport generates a valid 17-column OOXML Excel workbook readable by ExcelJS', async () => {
  const bytes = buildNinosXlsxBytes(
    [
      {
        id: 'reg-1',
        tipo_documento: 'RC',
        numero_documento: '1067999111',
        nombre_nino: 'Sofía Navidad',
        fecha_nacimiento: '2022-05-10',
        edad: 4,
        sexo: 'Niña',
        departamento: 'Córdoba',
        municipio: 'Montería',
        barrio_vereda: 'Barrio La Granja',
        nombre_acudiente: 'María Pérez',
        telefono: '3105556677',
        observaciones: 'Muñeca & libro <Navidad>',
        estado_entrega: 'Entregado',
        fecha_entrega: '2026-12-20T15:30:00.000Z',
        responsable_entrega: 'Ober Osorio',
      },
    ],
    { total: 1, de0a5: 1, de6a12: 0, entregados: 1, pendientes: 0 }
  );

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes));
  const ws = wb.getWorksheet('REGISTRO_NAVIDAD');
  assert.ok(ws, 'Worksheet REGISTRO_NAVIDAD should exist');
  assert.equal(ws.columnCount, 17);
  assert.equal(ws.getRow(4).getCell(5).value, 'Nombre Completo del Niño');
  assert.equal(ws.getRow(4).getCell(15).value, 'Estado de Entrega');
  assert.equal(ws.getRow(5).getCell(5).value, 'Sofía Navidad');
  assert.equal(ws.getRow(5).getCell(7).value, 4);
  assert.equal(ws.getRow(5).getCell(14).value, 'Muñeca & libro <Navidad>');
  assert.equal(ws.getRow(5).getCell(15).value, 'Entregado');
  assert.equal(ws.getRow(5).getCell(17).value, 'Ober Osorio');
});

test('Apps Script Code.gs supports public registration, HMAC admin auth, delivery control, barrios & delete', () => {
  const { post, sheets } = createAppsScriptSandbox({
    ADMIN_USER: 'coordinador',
    ADMIN_PASSWORD: 'ClaveSegura2026#Real',
  });

  // 1. Health check (public)
  const h = post({ action: 'health' });
  assert.equal(h.ok, true);
  assert.equal(h.columns, 16);

  // 2. Public registration works without auth & without autorizacion_datos checkbox
  const reg1 = post({
    action: 'public_create',
    data: {
      tipo_documento: 'RC',
      numero_documento: '1067888001',
      nombre_nino: 'Sofía Hermana',
      edad: 4,
      sexo: 'Niña',
      municipio: 'Montería',
      barrio_vereda: 'Barrio El Centro',
      nombre_acudiente: 'Elena Madre',
      telefono: '3101112233',
      observaciones: 'Juguete educativo',
    },
  });
  assert.equal(reg1.ok, true);
  assert.equal(reg1.status, 201);
  assert.equal(reg1.record, undefined, 'public_create must NOT leak child records');

  // Sibling with same guardian & phone succeeds
  const reg2 = post({
    action: 'public_create',
    data: {
      tipo_documento: 'TI',
      numero_documento: '1067888002',
      nombre_nino: 'Mateo Hermano',
      edad: 12,
      sexo: 'Niño',
      municipio: 'Montería',
      barrio_vereda: 'Barrio El Centro',
      nombre_acudiente: 'Elena Madre',
      telefono: '3101112233',
    },
  });
  assert.equal(reg2.ok, true);

  // Duplicate document is blocked
  const dup = post({
    action: 'public_create',
    data: {
      tipo_documento: 'RC',
      numero_documento: '1067888001',
      nombre_nino: 'Otro Nombre',
      edad: 5,
      sexo: 'Niño',
      municipio: 'Cereté',
      barrio_vereda: 'Centro',
      nombre_acudiente: 'Otro Acudiente',
      telefono: '3009998877',
    },
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.status, 409);

  // 2b. Public document lookup & inline public update
  const lookupMiss = post({ action: 'public_lookup', numero_documento: '9999999999' });
  assert.equal(lookupMiss.ok, true);
  assert.equal(lookupMiss.found, false);

  const lookupHit = post({ action: 'public_lookup', numero_documento: '1067888001' });
  assert.equal(lookupHit.ok, true);
  assert.equal(lookupHit.found, true);
  assert.equal(lookupHit.record.nombre_nino, 'Sofía Hermana');
  assert.equal(lookupHit.record.estado_entrega, undefined);

  const pubUpd = post({
    action: 'public_update',
    id: lookupHit.record.id,
    data: {
      tipo_documento: 'RC',
      numero_documento: '1067888001',
      nombre_nino: 'Sofía Hermana',
      edad: 4,
      sexo: 'Niña',
      municipio: 'Montería',
      barrio_vereda: 'Barrio El Centro',
      nombre_acudiente: 'Elena Madre',
      telefono: '3101112233',
      observaciones: 'Actualizado desde registro',
    },
  });
  assert.equal(pubUpd.ok, true);
  assert.equal(pubUpd.status, 200);

  const lookupAfter = post({ action: 'public_lookup', numero_documento: '1067888001' });
  assert.equal(lookupAfter.found, true);
  assert.equal(lookupAfter.record.observaciones, 'Actualizado desde registro');

  // Public update must NOT allow deleting/erasing existing saved info (admin only)
  const wipeAttempt = post({
    action: 'public_update',
    id: lookupHit.record.id,
    data: {
      tipo_documento: 'RC',
      numero_documento: '1067888001',
      nombre_nino: 'Sofía Hermana',
      edad: 4,
      sexo: 'Niña',
      municipio: 'Montería',
      barrio_vereda: 'Barrio El Centro',
      nombre_acudiente: 'Elena Madre',
      telefono: '3101112233',
      observaciones: '',
    },
  });
  assert.equal(wipeAttempt.ok, false);
  assert.equal(wipeAttempt.status, 403);

  // 3. Protected listing blocked without valid token
  const unauth = post({ action: 'list' });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.status, 401);

  // 4. Login with wrong password fails; correct password returns HMAC token
  const badLogin = post({ action: 'login', usuario: 'coordinador', clave: 'wrong' });
  assert.equal(badLogin.ok, false);
  assert.equal(badLogin.status, 401);

  const okLogin = post({
    action: 'login',
    usuario: 'coordinador',
    clave: 'ClaveSegura2026#Real',
  });
  assert.equal(okLogin.ok, true);
  assert.ok(okLogin.sessionToken && okLogin.sessionToken.includes('.'));
  const token = okLogin.sessionToken;

  // Tampered token rejected
  const tampered = post({ action: 'list', sessionToken: `${token}x` });
  assert.equal(tampered.ok, false);
  assert.equal(tampered.status, 401);

  // 5. Authenticated list returns 2 rows & accurate 0-5 / 6-12 stats
  const listed = post({ action: 'list', sessionToken: token });
  assert.equal(listed.ok, true);
  assert.equal(listed.registros.length, 2);
  assert.deepEqual(listed.stats, {
    total: 2,
    de0a5: 1,
    de6a12: 1,
    pendientes: 2,
    entregados: 0,
    porcentajeEntregados: 0,
  });

  const sofia = listed.registros.find((r) => r.nombre_nino === 'Sofía Hermana');
  assert.ok(sofia);

  // 6. Delivery control & double-delivery guard
  const deliv1 = post({
    action: 'deliver',
    sessionToken: token,
    id: sofia.id,
    estado_entrega: 'Entregado',
    responsable_entrega: 'Ober Osorio',
  });
  assert.equal(deliv1.ok, true);
  assert.equal(deliv1.record.estado_entrega, 'Entregado');
  assert.ok(deliv1.record.fecha_entrega);
  assert.equal(deliv1.stats.entregados, 1);
  assert.equal(deliv1.stats.porcentajeEntregados, 50);

  const doubleDeliv = post({
    action: 'deliver',
    sessionToken: token,
    id: sofia.id,
    estado_entrega: 'Entregado',
    responsable_entrega: 'Otro',
  });
  assert.equal(doubleDeliv.ok, false);
  assert.equal(doubleDeliv.status, 409);
  assert.equal(doubleDeliv.code, 'ALREADY_DELIVERED');

  // Confirming explicitly allows update/revert
  const revert = post({
    action: 'deliver',
    sessionToken: token,
    id: sofia.id,
    estado_entrega: 'Pendiente',
    confirmar_cambio: true,
  });
  assert.equal(revert.ok, true);
  assert.equal(revert.record.estado_entrega, 'Pendiente');
  assert.equal(revert.record.fecha_entrega, '');

  // 7. Barrios configuration (public read, admin write/delete)
  const addB = post({
    action: 'barrios_add',
    sessionToken: token,
    departamento: 'Córdoba',
    municipio: 'Montería',
    nombre: 'Barrio La Granja',
  });
  assert.equal(addB.ok, true);
  const listB = post({ action: 'barrios_list', departamento: 'Córdoba', municipio: 'Montería' });
  assert.equal(listB.barrios.length, 1);
  const delB = post({ action: 'barrios_delete', sessionToken: token, id: addB.barrio.id });
  assert.equal(delB.ok, true);

  // 8. Delete record cleanly
  const delRec = post({ action: 'delete', sessionToken: token, id: sofia.id });
  assert.equal(delRec.ok, true);
  assert.equal(delRec.stats.total, 1);
  assert.equal(sheets.get('REGISTRO_NAVIDAD')._rows.length, 2); // header + 1 remaining row
});
