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

test('Full-stack API: auth, CORS, delivery control, stats 0-5 & 6-12, sorting, pagination & filtered Excel', async (t) => {
  const ctx = await startTestServer();
  t.after(() => ctx.close());

  let sessionCookie = '';
  let bearerToken = '';

  await t.test('1. Protects listing/stats/export, supports CORS for GitHub Pages, and allows public registration', async () => {
    const listRes = await fetch(`${ctx.baseUrl}/api/ninos`);
    assert.equal(listRes.status, 401);

    const statsRes = await fetch(`${ctx.baseUrl}/api/stats`);
    assert.equal(statsRes.status, 401);

    const excelRes = await fetch(`${ctx.baseUrl}/api/ninos/export/excel`);
    assert.equal(excelRes.status, 401);

    // CORS allowlist for GitHub Pages
    const corsRes = await fetch(`${ctx.baseUrl}/api/health`, {
      headers: { Origin: 'https://oberosorio.github.io' },
    });
    assert.equal(corsRes.headers.get('access-control-allow-origin'), 'https://oberosorio.github.io');
    assert.equal(corsRes.headers.get('access-control-allow-credentials'), 'true');
    const health = await corsRes.json();
    assert.equal(health.columns, 16);

    // External identity lookup endpoint must not exist
    const removedLookup = await fetch(`${ctx.baseUrl}/api/identidad/consultar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo_documento: 'RC', numero_documento: '1067000111' }),
    });
    assert.equal(removedLookup.status, 404);

    // Public registration requires data authorization and does NOT leak stats or record list
    const noConsent = await fetch(`${ctx.baseUrl}/api/ninos`, {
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
        autorizacion_datos: false,
      }),
    });
    assert.equal(noConsent.status, 400);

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

  await t.test('2. Authenticates via HttpOnly cookie AND server-signed Bearer token', async () => {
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
    const loginBody = await ok.json();
    bearerToken = loginBody.sessionToken;
    assert.ok(sessionCookie.startsWith('rnav_session='));
    assert.ok(ok.headers.get('set-cookie').includes('HttpOnly'));
    assert.ok(bearerToken && bearerToken.includes('.'));

    // Bearer token works independently (cross-origin support)
    const bearerCheck = await fetch(`${ctx.baseUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    const sessionJson = await bearerCheck.json();
    assert.equal(sessionJson.authenticated, true);
  });

  let sofiaId = '';
  let mateoId = '';
  let camilaId = '';

  await t.test('3. Prevents duplicate documents, allows siblings, and calculates consistent 0-5 & 6-12 stats', async () => {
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
        observaciones: 'Cuentos navideños',
        autorizacion_datos: true,
      }),
    });
    assert.equal(r1.status, 201);
    const d1 = await r1.json();
    sofiaId = d1.record.id;
    assert.equal(d1.record.estado_entrega, 'Pendiente');

    // Duplicate document blocked
    const dup = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'RC',
        numero_documento: '1067111222',
        nombre_nino: 'Otra Persona',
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
    assert.equal(dup.status, 409);

    // Sibling allowed
    const r2 = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        tipo_documento: 'TI',
        numero_documento: '1067111333',
        nombre_nino: 'Alejandro Martínez Gómez',
        edad: 12,
        sexo: 'Niño',
        departamento: 'Córdoba',
        municipio: 'Montería',
        barrio_vereda: 'Barrio La Granja',
        nombre_acudiente: 'María Gómez Pérez',
        telefono: '3104567890',
        observaciones: 'Balón',
        autorizacion_datos: true,
      }),
    });
    assert.equal(r2.status, 201);
    const d2 = await r2.json();
    mateoId = d2.record.id;

    // Consistent age ranges: total=3 -> de0a5=2 (3, 4), de6a12=1 (12)
    assert.equal(d2.stats.total, 3);
    assert.equal(d2.stats.de0a5, 2);
    assert.equal(d2.stats.de6a12, 1);
    assert.equal(d2.stats.de0a5 + d2.stats.de6a12, d2.stats.total);
    assert.equal(d2.stats.pendientes, 3);
    assert.equal(d2.stats.entregados, 0);
  });

  await t.test('4. Controls gift delivery, records auto date, blocks double-delivery without confirmation', async () => {
    // Mark Sofía as Entregado
    const deliv = await fetch(`${ctx.baseUrl}/api/ninos/${sofiaId}/entrega`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearerToken}` },
      body: JSON.stringify({
        estado_entrega: 'Entregado',
        responsable_entrega: 'Ober Osorio',
      }),
    });
    assert.equal(deliv.status, 200);
    const dBody = await deliv.json();
    assert.equal(dBody.record.estado_entrega, 'Entregado');
    assert.ok(dBody.record.fecha_entrega.length >= 10);
    assert.equal(dBody.record.responsable_entrega, 'Ober Osorio');
    assert.equal(dBody.stats.entregados, 1);
    assert.equal(dBody.stats.pendientes, 2);
    assert.equal(dBody.stats.porcentajeEntregados, 33);

    // Double-delivery without confirmar_cambio MUST return 409 ALREADY_DELIVERED
    const dbl = await fetch(`${ctx.baseUrl}/api/ninos/${sofiaId}/entrega`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearerToken}` },
      body: JSON.stringify({
        estado_entrega: 'Entregado',
        responsable_entrega: 'Otra Persona',
      }),
    });
    assert.equal(dbl.status, 409);
    const dblJson = await dbl.json();
    assert.equal(dblJson.code, 'ALREADY_DELIVERED');

    // Editing child data preserves delivery state
    const editRes = await fetch(`${ctx.baseUrl}/api/ninos/${sofiaId}`, {
      method: 'PUT',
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
        observaciones: 'Muñeca navideña',
        autorizacion_datos: true,
      }),
    });
    assert.equal(editRes.status, 200);
    const editJson = await editRes.json();
    assert.equal(editJson.record.estado_entrega, 'Entregado');
    assert.equal(editJson.record.responsable_entrega, 'Ober Osorio');
  });

  await t.test('5. Supports alphabetical sorting, municipio/entrega filters, pagination & filtered 17-col Excel', async () => {
    // Alphabetical sort A -> Z
    const sortedRes = await fetch(`${ctx.baseUrl}/api/ninos?sort=nombre_asc&page=1&pageSize=10`, {
      headers: { Cookie: sessionCookie },
    });
    const sorted = await sortedRes.json();
    assert.equal(sorted.registros[0].nombre_nino, 'Alejandro Martínez Gómez');
    assert.equal(sorted.registros[1].nombre_nino, 'Lucía Vargas Pública');
    assert.equal(sorted.registros[2].nombre_nino, 'Sofía Martínez Gómez');
    assert.equal(sorted.pagination.totalItems, 3);

    // Filter by estado_entrega=Entregado
    const deliveredOnly = await fetch(`${ctx.baseUrl}/api/ninos?estado_entrega=Entregado`, {
      headers: { Cookie: sessionCookie },
    });
    const deliveredJson = await deliveredOnly.json();
    assert.equal(deliveredJson.registros.length, 1);
    assert.equal(deliveredJson.registros[0].id, sofiaId);

    // Export Excel WITH filter estado_entrega=Entregado -> must export ONLY 1 data row & 17 columns!
    const excelRes = await fetch(
      `${ctx.baseUrl}/api/ninos/export/excel?estado_entrega=Entregado`,
      { headers: { Authorization: `Bearer ${bearerToken}` } }
    );
    assert.equal(excelRes.status, 200);
    const buffer = Buffer.from(await excelRes.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.getWorksheet('Niños Registrados');
    assert.ok(ws);
    assert.equal(ws.getRow(4).cellCount, 17);
    assert.equal(ws.rowCount, 5); // Title + summary + blank + header + 1 filtered row
    assert.equal(ws.getRow(5).getCell(4).value, 'Sofía Martínez Gómez');
    assert.equal(ws.getRow(5).getCell(15).value, 'Entregado');
    assert.equal(ws.getRow(5).getCell(17).value, 'Ober Osorio');
  });

  await t.test('6. Deletes child record cleanly and updates stats', async () => {
    const del = await fetch(`${ctx.baseUrl}/api/ninos/${mateoId}`, {
      method: 'DELETE',
      headers: { Cookie: sessionCookie },
    });
    assert.equal(del.status, 200);
    const delJson = await del.json();
    assert.equal(delJson.stats.total, 2);
    assert.equal(delJson.stats.de6a12, 0);
  });
});
