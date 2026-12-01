const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ExcelJS = require('exceljs');
const { createApp } = require('../server/index');
const config = require('../server/config');

async function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'navidad-test-'));
  const dbPath = path.join(tmpDir, 'test_ninos.db');
  const { app, repo } = createApp({
    dbOptions: { useGoogleSheets: false, useSupabase: false, sqliteDbPath: dbPath },
    identityOptions: { identityApi: { url: '' } },
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    dbPath,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      repo.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

function extractCookie(res) {
  const setCookie = res.headers.get('set-cookie');
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

test('Full-stack API: auth protection, identity lookup endpoint, Ley 1581 consent, CRUD, duplicates & Excel export', async (t) => {
  const ctx = await startTestServer();
  t.after(() => ctx.close());

  let sessionCookie = '';

  await t.test('1. Protects listing/stats/export while allowing public registration with Ley 1581 consent', async () => {
    const listRes = await fetch(`${ctx.baseUrl}/api/ninos`);
    assert.equal(listRes.status, 401);

    const statsRes = await fetch(`${ctx.baseUrl}/api/stats`);
    assert.equal(statsRes.status, 401);

    const excelRes = await fetch(`${ctx.baseUrl}/api/ninos/export/excel`);
    assert.equal(excelRes.status, 401);

    // Identity lookup requires Ley 1581 consent from public callers
    const lookupNoConsent = await fetch(`${ctx.baseUrl}/api/identidad/consultar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo_documento: 'RC', numero_documento: '1067000111' }),
    });
    assert.equal(lookupNoConsent.status, 403);

    // With consent, returns honest 503 unavailable when no institutional API is configured
    const lookupUnavailable = await fetch(`${ctx.baseUrl}/api/identidad/consultar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo_documento: 'RC',
        numero_documento: '1067000111',
        autorizacion_datos: true,
      }),
    });
    assert.equal(lookupUnavailable.status, 503);
    const lookupBody = await lookupUnavailable.json();
    assert.equal(lookupBody.status, 'unavailable');
    assert.equal(lookupBody.data, null);

    // Public registration works without login and does NOT leak stats or record list
    const pubReg = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo_documento: 'RC',
        numero_documento: '1067000111',
        nombre_nino: 'Lucía Vargas Pública',
        edad: 3,
        sexo: 'Niña',
        departamento: 'Córdoba',
        municipio: 'Cotorra',
        barrio_vereda: 'Barrio El Centro',
        nombre_acudiente: 'Elena Vargas',
        telefono: '3001112233',
        autorizacion_datos: true,
      }),
    });
    assert.equal(pubReg.status, 201);
    const pubBody = await pubReg.json();
    assert.equal(pubBody.ok, true);
    assert.equal(pubBody.stats, undefined);
    assert.equal(pubBody.record, undefined);
  });

  await t.test('2. Rejects invalid login and accepts valid coordinator credentials', async () => {
    const bad = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: config.adminUser, clave: 'wrong-password' }),
    });
    assert.equal(bad.status, 401);

    const ok = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: config.adminUser, clave: config.adminPassword }),
    });
    assert.equal(ok.status, 200);
    sessionCookie = extractCookie(ok);
    assert.ok(sessionCookie.startsWith('rnav_session='));
    assert.ok(ok.headers.get('set-cookie').includes('HttpOnly'));
  });

  await t.test('3. Rejects incomplete records, missing consent, invalid document, age > 12, and invalid sexo', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'INVALID',
        numero_documento: '12',
        nombre_nino: 'A',
        edad: 13,
        sexo: 'Masculino',
        departamento: 'NoExiste',
        municipio: '',
        barrio_vereda: '',
        nombre_acudiente: '',
        telefono: '123',
        autorizacion_datos: false,
      }),
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.errors.tipo_documento);
    assert.ok(data.errors.numero_documento);
    assert.ok(data.errors.nombre_nino);
    assert.ok(data.errors.edad);
    assert.ok(data.errors.sexo);
    assert.ok(data.errors.departamento);
    assert.ok(data.errors.barrio_vereda);
    assert.ok(data.errors.nombre_acudiente);
    assert.ok(data.errors.telefono);
    assert.ok(data.errors.autorizacion_datos);
  });

  let sofiaId = '';
  let mateoId = '';
  let camilaId = '';

  await t.test('4. Creates records with document, computes age from birth date, prevents duplicate documents & allows siblings', async () => {
    // Register Sofía with birth date -> age auto-calculated
    const r1 = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'RC',
        numero_documento: '1067111222',
        nombre_nino: 'Sofía Martínez Gómez',
        fecha_nacimiento: '2022-03-15',
        edad: 4,
        sexo: 'Niña',
        departamento: 'Córdoba',
        municipio: 'Montería',
        barrio_vereda: 'Barrio La Granja',
        nombre_acudiente: 'María Gómez Pérez',
        telefono: '3104567890',
        observaciones: 'Le gustan los cuentos de Navidad',
        autorizacion_datos: true,
      }),
    });
    assert.equal(r1.status, 201);
    const d1 = await r1.json();
    sofiaId = d1.record.id;
    assert.equal(d1.record.tipo_documento, 'RC');
    assert.equal(d1.record.numero_documento, '1067111222');
    assert.equal(d1.record.fecha_nacimiento, '2022-03-15');
    assert.equal(d1.stats.total, 2);
    assert.equal(d1.stats.de0a5, 2);

    // Duplicate document MUST be blocked with 409 even with a different name
    const dupDoc = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'RC',
        numero_documento: '1067111222',
        nombre_nino: 'Otra Persona Distinta',
        edad: 4,
        sexo: 'Niña',
        departamento: 'Córdoba',
        municipio: 'Montería',
        barrio_vereda: 'Barrio La Granja',
        nombre_acudiente: 'Otro Acudiente',
        telefono: '3109998877',
        autorizacion_datos: true,
      }),
    });
    assert.equal(dupDoc.status, 409);

    // Sibling with DIFFERENT document and name but SAME guardian and phone MUST succeed!
    const r2 = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'TI',
        numero_documento: '1067111333',
        nombre_nino: 'Mateo Martínez Gómez',
        edad: 9,
        sexo: 'Niño',
        departamento: 'Córdoba',
        municipio: 'Montería',
        barrio_vereda: 'Barrio La Granja',
        nombre_acudiente: 'María Gómez Pérez',
        telefono: '3104567890',
        observaciones: 'Balón de fútbol',
        autorizacion_datos: true,
      }),
    });
    assert.equal(r2.status, 201);
    const d2 = await r2.json();
    mateoId = d2.record.id;
    assert.equal(d2.stats.total, 3);
    assert.equal(d2.stats.de6a11, 1);

    // Child aged 12 (max allowed age)
    const r3 = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'TI',
        numero_documento: '1067111444',
        nombre_nino: 'Camila Rojas Díaz',
        edad: 12,
        sexo: 'Niña',
        departamento: 'Córdoba',
        municipio: 'Lorica',
        barrio_vereda: 'Vereda Las Flores',
        nombre_acudiente: 'Carlos Rojas',
        telefono: '3209876543',
        autorizacion_datos: true,
      }),
    });
    assert.equal(r3.status, 201);
    const d3 = await r3.json();
    camilaId = d3.record.id;
    assert.equal(d3.stats.total, 4);
    assert.equal(d3.stats.de12, 1);
  });

  await t.test('5. Supports search by name/document and filters by age, sex, and location', async () => {
    const byName = await fetch(`${ctx.baseUrl}/api/ninos?search=sofia`, {
      headers: { Cookie: sessionCookie },
    });
    const dName = await byName.json();
    assert.equal(dName.registros.length, 1);
    assert.equal(dName.registros[0].id, sofiaId);

    const byAge = await fetch(`${ctx.baseUrl}/api/ninos?edad=6-11`, {
      headers: { Cookie: sessionCookie },
    });
    const dAge = await byAge.json();
    assert.equal(dAge.registros.length, 1);
    assert.equal(dAge.registros[0].id, mateoId);

    const byLoc = await fetch(
      `${ctx.baseUrl}/api/ninos?sexo=${encodeURIComponent('Niña')}&departamento=${encodeURIComponent(
        'Córdoba'
      )}&barrio_vereda=${encodeURIComponent('Vereda Las Flores')}`,
      { headers: { Cookie: sessionCookie } }
    );
    const dLoc = await byLoc.json();
    assert.equal(dLoc.registros.length, 1);
    assert.equal(dLoc.registros[0].id, camilaId);
  });

  await t.test('6. Updates a record and automatically recalculates statistics', async () => {
    const upd = await fetch(`${ctx.baseUrl}/api/ninos/${sofiaId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'TI',
        numero_documento: '1067111222',
        nombre_nino: 'Sofía Martínez Gómez',
        edad: 7,
        sexo: 'Niña',
        departamento: 'Córdoba',
        municipio: 'Cereté',
        barrio_vereda: 'Barrio Santa Clara',
        nombre_acudiente: 'María Gómez Pérez',
        telefono: '3104567890',
        observaciones: 'Actualizado a 7 años',
        autorizacion_datos: true,
      }),
    });
    assert.equal(upd.status, 200);
    const dUpd = await upd.json();
    assert.equal(dUpd.record.edad, 7);
    assert.equal(dUpd.record.tipo_documento, 'TI');
    assert.equal(dUpd.stats.total, 4);
    assert.equal(dUpd.stats.de0a5, 1);
    assert.equal(dUpd.stats.de6a11, 2);
  });

  await t.test('7. Exports a valid 14-column styled Excel (.xlsx) workbook', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/ninos/export/excel`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(res.status, 200);
    const buffer = Buffer.from(await res.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const sheet = wb.getWorksheet('Niños Registrados');
    assert.ok(sheet);
    assert.equal(sheet.rowCount, 8);
    assert.equal(sheet.getRow(4).getCell(2).value, 'Tipo doc.');
    assert.equal(sheet.getRow(4).getCell(3).value, 'Documento');
  });

  await t.test('8. Deletes a child record and clears session cleanly', async () => {
    const del = await fetch(`${ctx.baseUrl}/api/ninos/${camilaId}`, {
      method: 'DELETE',
      headers: { Cookie: sessionCookie },
    });
    assert.equal(del.status, 200);
    const dDel = await del.json();
    assert.equal(dDel.stats.total, 3);
    assert.equal(dDel.stats.de12, 0);

    const logout = await fetch(`${ctx.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: sessionCookie },
    });
    assert.equal(logout.status, 200);
  });
});
