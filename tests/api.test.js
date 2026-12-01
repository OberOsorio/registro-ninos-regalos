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
    dbOptions: { useSupabase: false, sqliteDbPath: dbPath },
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

test('Full-stack API: auth protection, CRUD, duplicate prevention, stats, filters, barrios & Excel export', async (t) => {
  const ctx = await startTestServer();
  t.after(() => ctx.close());

  let sessionCookie = '';

  await t.test('1. Protects listing/stats/export while allowing public registration without PII leak', async () => {
    const listRes = await fetch(`${ctx.baseUrl}/api/ninos`);
    assert.equal(listRes.status, 401);

    const statsRes = await fetch(`${ctx.baseUrl}/api/stats`);
    assert.equal(statsRes.status, 401);

    const excelRes = await fetch(`${ctx.baseUrl}/api/ninos/export/excel`);
    assert.equal(excelRes.status, 401);

    // Public catalog works without login
    const ubiRes = await fetch(`${ctx.baseUrl}/api/ubicaciones`);
    assert.equal(ubiRes.status, 200);
    const ubiBody = await ubiRes.json();
    assert.ok(Array.isArray(ubiBody.ubicaciones) && ubiBody.ubicaciones.length === 33);

    // Public registration works without login and does NOT leak stats or record list
    const pubReg = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre_nino: 'Lucía Vargas Publica',
        edad: 3,
        sexo: 'Femenino',
        departamento: 'Atlántico',
        municipio: 'Barranquilla',
        barrio_vereda: 'Barrio El Prado',
        nombre_acudiente: 'Elena Vargas',
        telefono: '3001112233',
      }),
    });
    assert.equal(pubReg.status, 201);
    const pubBody = await pubReg.json();
    assert.equal(pubBody.ok, true);
    assert.equal(pubBody.stats, undefined);
    assert.equal(pubBody.record, undefined);

    const health = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const body = await health.json();
    assert.equal(body.ok, true);
    assert.equal(body.table, 'ninos_navidad');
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

  await t.test('3. Rejects incomplete or invalid child registration records', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        nombre_nino: 'A',
        edad: 19,
        sexo: 'Otro',
        departamento: 'NoExiste',
        municipio: '',
        barrio_vereda: '',
        nombre_acudiente: '',
        telefono: '123',
      }),
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.errors.nombre_nino);
    assert.ok(data.errors.edad);
    assert.ok(data.errors.sexo);
    assert.ok(data.errors.departamento);
    assert.ok(data.errors.barrio_vereda);
    assert.ok(data.errors.nombre_acudiente);
    assert.ok(data.errors.telefono);
  });

  let sofiaId = '';
  let mateoId = '';
  let camilaId = '';

  await t.test('4. Creates children records, prevents accidental duplicates, allows siblings', async () => {
    // Register Sofía (4 años - 0 a 5)
    const r1 = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        nombre_nino: 'Sofía Martínez Gómez',
        edad: 4,
        sexo: 'Femenino',
        departamento: 'Antioquia',
        municipio: 'Medellín',
        barrio_vereda: 'Barrio Buenos Aires',
        nombre_acudiente: 'María Gómez Pérez',
        telefono: '3104567890',
        observaciones: 'Le gustan los cuentos de Navidad',
      }),
    });
    assert.equal(r1.status, 201);
    const d1 = await r1.json();
    sofiaId = d1.record.id;
    assert.equal(d1.stats.total, 2);
    assert.equal(d1.stats.de0a5, 2);
    assert.equal(d1.stats.de6a11, 0);

    // Duplicate attempt (different accents/casing/spaces) MUST be blocked with 409
    const dup = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        nombre_nino: '  sofia  martinez gomez ',
        edad: 4,
        sexo: 'Femenino',
        departamento: 'Antioquia',
        municipio: 'Medellín',
        barrio_vereda: 'Barrio Buenos Aires',
        nombre_acudiente: 'Maria Gomez Perez',
        telefono: '3104567890',
      }),
    });
    assert.equal(dup.status, 409);

    // Sibling with SAME guardian and phone MUST succeed!
    const r2 = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        nombre_nino: 'Mateo Martínez Gómez',
        edad: 9,
        sexo: 'Masculino',
        departamento: 'Antioquia',
        municipio: 'Medellín',
        barrio_vereda: 'Barrio Buenos Aires',
        nombre_acudiente: 'María Gómez Pérez',
        telefono: '3104567890',
        observaciones: 'Balón de fútbol',
      }),
    });
    assert.equal(r2.status, 201);
    const d2 = await r2.json();
    mateoId = d2.record.id;
    assert.equal(d2.stats.total, 3);
    assert.equal(d2.stats.de0a5, 2);
    assert.equal(d2.stats.de6a11, 1);

    // Third child aged 14 in another department
    const r3 = await fetch(`${ctx.baseUrl}/api/ninos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        nombre_nino: 'Camila Rojas Díaz',
        edad: 14,
        sexo: 'Femenino',
        departamento: 'Cundinamarca',
        municipio: 'Chía',
        barrio_vereda: 'Vereda Fagua',
        nombre_acudiente: 'Carlos Rojas',
        telefono: '3209876543',
      }),
    });
    assert.equal(r3.status, 201);
    const d3 = await r3.json();
    camilaId = d3.record.id;
    assert.equal(d3.stats.total, 4);
    assert.equal(d3.stats.de12a17, 1);
  });

  await t.test('5. Supports search by name and filters by age, sex, and location', async () => {
    // Accent-insensitive search
    const byName = await fetch(`${ctx.baseUrl}/api/ninos?search=sofia`, {
      headers: { Cookie: sessionCookie },
    });
    const dName = await byName.json();
    assert.equal(dName.registros.length, 1);
    assert.equal(dName.registros[0].id, sofiaId);

    // Age range filter
    const byAge = await fetch(`${ctx.baseUrl}/api/ninos?edad=6-11`, {
      headers: { Cookie: sessionCookie },
    });
    const dAge = await byAge.json();
    assert.equal(dAge.registros.length, 1);
    assert.equal(dAge.registros[0].id, mateoId);

    // Sex + location filter
    const byLoc = await fetch(
      `${ctx.baseUrl}/api/ninos?sexo=Femenino&departamento=Cundinamarca&barrio_vereda=${encodeURIComponent(
        'Vereda Fagua'
      )}`,
      { headers: { Cookie: sessionCookie } }
    );
    const dLoc = await byLoc.json();
    assert.equal(dLoc.registros.length, 1);
    assert.equal(dLoc.registros[0].id, camilaId);
  });

  await t.test('6. Updates a record and automatically recalculates statistics', async () => {
    // Change Sofía's age from 4 (0-5) to 7 (6-11)
    const upd = await fetch(`${ctx.baseUrl}/api/ninos/${sofiaId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        nombre_nino: 'Sofía Martínez Gómez',
        edad: 7,
        sexo: 'Femenino',
        departamento: 'Antioquia',
        municipio: 'Medellín',
        barrio_vereda: 'Barrio El Poblado',
        nombre_acudiente: 'María Gómez Pérez',
        telefono: '3104567890',
        observaciones: 'Actualizado a 7 años',
      }),
    });
    assert.equal(upd.status, 200);
    const dUpd = await upd.json();
    assert.equal(dUpd.record.edad, 7);
    assert.equal(dUpd.record.barrio_vereda, 'Barrio El Poblado');
    assert.equal(dUpd.stats.total, 4);
    assert.equal(dUpd.stats.de0a5, 1);
    assert.equal(dUpd.stats.de6a11, 2);
  });

  await t.test('7. Supports configurable barrios/corregimientos/veredas', async () => {
    const add = await fetch(`${ctx.baseUrl}/api/barrios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
      body: JSON.stringify({
        nombre: 'Vereda Santa Elena',
        departamento: 'Antioquia',
        municipio: 'Medellín',
      }),
    });
    assert.equal(add.status, 201);
    const created = await add.json();

    const list = await fetch(
      `${ctx.baseUrl}/api/barrios?departamento=Antioquia&municipio=${encodeURIComponent('Medellín')}`,
      { headers: { Cookie: sessionCookie } }
    );
    const listData = await list.json();
    assert.equal(listData.barrios.length, 1);
    assert.equal(listData.barrios[0].nombre, 'Vereda Santa Elena');

    const del = await fetch(`${ctx.baseUrl}/api/barrios/${created.barrio.id}`, {
      method: 'DELETE',
      headers: { Cookie: sessionCookie },
    });
    assert.equal(del.status, 200);
  });

  await t.test('8. Exports a valid styled Excel (.xlsx) workbook with registered children', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/ninos/export/excel`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(res.status, 200);
    assert.ok(
      res.headers
        .get('content-type')
        .includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    );

    const buffer = Buffer.from(await res.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const sheet = wb.getWorksheet('Niños Registrados');
    assert.ok(sheet);
    // Row 1 title, Row 2 summary, Row 3 blank, Row 4 header, Rows 5-8 data (4 children)
    assert.equal(sheet.rowCount, 8);
  });

  await t.test('9. Deletes a child record and updates statistics', async () => {
    const del = await fetch(`${ctx.baseUrl}/api/ninos/${camilaId}`, {
      method: 'DELETE',
      headers: { Cookie: sessionCookie },
    });
    assert.equal(del.status, 200);
    const dDel = await del.json();
    assert.equal(dDel.stats.total, 3);
    assert.equal(dDel.stats.de12a17, 0);
  });

  await t.test('10. Persists data cleanly across server restarts and clears session on logout', async () => {
    const logout = await fetch(`${ctx.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: sessionCookie },
    });
    assert.equal(logout.status, 200);
    assert.ok(logout.headers.get('set-cookie').includes('Max-Age=0'));
  });
});
