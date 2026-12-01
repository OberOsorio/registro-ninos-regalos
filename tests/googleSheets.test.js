const test = require('node:test');
const assert = require('node:assert/strict');
const { createGoogleSheetsRepository, REGISTRO_HEADERS } = require('../server/db/googleSheetsRepository');
const { validateNinoInput } = require('../server/validation');

function createInMemorySheetsTransport() {
  const tabs = new Map();

  function parseTabAndRow(range) {
    const [tab, cells] = range.split('!');
    return { tab, cells };
  }

  return {
    kind: 'memory',
    tabs,

    async ensureTab(tabName, headers) {
      if (!tabs.has(tabName)) {
        tabs.set(tabName, [headers]);
      }
    },

    async readRange(range) {
      const { tab, cells } = parseTabAndRow(range);
      const rows = tabs.get(tab) || [];
      if (cells.startsWith('A2')) {
        return rows.slice(1).map((r) => r.map((v) => String(v).replace(/^'/, '')));
      }
      if (cells.startsWith('A1')) {
        return rows.length > 0 ? [rows[0]] : [];
      }
      return rows;
    },

    async appendRow(tabName, row) {
      const rows = tabs.get(tabName) || [];
      rows.push(row);
      tabs.set(tabName, rows);
    },

    async writeRow(range, row) {
      const { tab, cells } = parseTabAndRow(range);
      const match = /A(\d+)/.exec(cells);
      const rowIndex = Number(match[1]) - 1;
      const rows = tabs.get(tab) || [];
      rows[rowIndex] = row;
      tabs.set(tab, rows);
    },

    async deleteRow(tabName, rowNumber) {
      const rows = tabs.get(tabName) || [];
      rows.splice(rowNumber - 1, 1);
      tabs.set(tabName, rows);
    },
  };
}

test('GoogleSheetsRepository: 16-column layout, duplicate protection, delivery tracking, edit, pagination & delete', async () => {
  const transport = createInMemorySheetsTransport();
  const repo = createGoogleSheetsRepository({
    spreadsheetId: '1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q',
    tabName: 'REGISTRO_NAVIDAD',
    transport,
  });

  const v1 = validateNinoInput({
    tipo_documento: 'RC',
    numero_documento: '1067999111',
    nombre_nino: 'Samuel Torres Díaz',
    fecha_nacimiento: '2021-04-10',
    edad: 5,
    sexo: 'Niño',
    departamento: 'Córdoba',
    municipio: 'Cotorra',
    barrio_vereda: 'Barrio El Centro',
    nombre_acudiente: 'Pedro Torres',
    telefono: '3115556677',
    observaciones: 'Carrito de juguete',
    autorizacion_datos: true,
  });
  assert.equal(v1.valid, true);

  const created = await repo.createNino(v1.data);
  assert.ok(created.id);
  assert.equal(created.estado_entrega, 'Pendiente');
  assert.equal(transport.tabs.get('REGISTRO_NAVIDAD')[0].length, 16);
  assert.deepEqual(transport.tabs.get('REGISTRO_NAVIDAD')[0], REGISTRO_HEADERS);

  // Duplicate document rejected
  await assert.rejects(() => repo.createNino(v1.data), /Ya existe un niño registrado con el documento/);

  // Mark gift as Entregado
  const delivered = await repo.updateEntrega(created.id, {
    estado_entrega: 'Entregado',
    responsable_entrega: 'Coordinador Navidad',
    confirmar_cambio: false,
  });
  assert.equal(delivered.estado_entrega, 'Entregado');
  assert.ok(delivered.fecha_entrega.length >= 10);
  assert.equal(delivered.responsable_entrega, 'Coordinador Navidad');

  // Second delivery without confirmar_cambio blocked
  await assert.rejects(
    () =>
      repo.updateEntrega(created.id, {
        estado_entrega: 'Entregado',
        responsable_entrega: 'Otro',
        confirmar_cambio: false,
      }),
    /ya fue marcado como entregado/
  );

  // Edit record preserves delivery status
  const vEdit = validateNinoInput({
    tipo_documento: 'TI',
    numero_documento: '1067999111',
    nombre_nino: 'Samuel Torres Díaz',
    edad: 12,
    sexo: 'Niño',
    departamento: 'Córdoba',
    municipio: 'Montería',
    barrio_vereda: 'Barrio La Granja',
    nombre_acudiente: 'Pedro Torres',
    telefono: '3115556677',
    observaciones: 'Bicicleta',
    autorizacion_datos: true,
  });
  const updated = await repo.updateNino(created.id, vEdit.data);
  assert.equal(updated.edad, 12);
  assert.equal(updated.municipio, 'Montería');
  assert.equal(updated.estado_entrega, 'Entregado');
  assert.equal(updated.responsable_entrega, 'Coordinador Navidad');

  const dash = await repo.queryDashboard({ estado_entrega: 'Entregado', sort: 'nombre_asc' });
  assert.equal(dash.registros.length, 1);
  assert.equal(dash.stats.total, 1);
  assert.equal(dash.stats.de0a5, 0);
  assert.equal(dash.stats.de6a12, 1);
  assert.equal(dash.stats.entregados, 1);
  assert.equal(dash.stats.pendientes, 0);
  assert.equal(dash.stats.porcentajeEntregados, 100);

  // Delete record
  await repo.deleteNino(created.id);
  const statsAfterDelete = await repo.getStats();
  assert.equal(statsAfterDelete.total, 0);
});
