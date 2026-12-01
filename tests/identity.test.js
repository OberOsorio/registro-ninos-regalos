const test = require('node:test');
const assert = require('node:assert/strict');
const { calcularEdadDesdeFecha, normalizarSexoExterno, maskDocumentNumber } = require('../server/validation');
const { createIdentityService } = require('../server/services/identityService');

test('Identity helpers: exact age calculation, sex normalization, and document masking', () => {
  const ref = new Date(2026, 10, 30); // 2026-11-30

  assert.equal(calcularEdadDesdeFecha('2020-11-30', ref), 6); // Cumpleaños hoy
  assert.equal(calcularEdadDesdeFecha('2020-12-01', ref), 5); // Cumpleaños mañana
  assert.equal(calcularEdadDesdeFecha('2020-11-29', ref), 6); // Cumpleaños ayer
  assert.equal(calcularEdadDesdeFecha('2026-11-30', ref), 0); // Recién nacido hoy
  assert.equal(calcularEdadDesdeFecha('2020-02-29', ref), 6); // Año bisiesto válido
  assert.equal(calcularEdadDesdeFecha('2021-02-29', ref), null); // Fecha inexistente
  assert.equal(calcularEdadDesdeFecha('2027-01-01', ref), null); // Fecha futura
  assert.equal(calcularEdadDesdeFecha('invalida', ref), null);

  assert.equal(normalizarSexoExterno('Masculino'), 'Niño');
  assert.equal(normalizarSexoExterno('M'), 'Niño');
  assert.equal(normalizarSexoExterno('Femenino'), 'Niña');
  assert.equal(normalizarSexoExterno('F'), 'Niña');
  assert.equal(normalizarSexoExterno('Desconocido'), '');

  assert.equal(maskDocumentNumber('1067890123'), '•••••••123');
  assert.equal(maskDocumentNumber('12345'), '••••345');
});

test('IdentityService: honest unavailability when unconfigured (no fake data)', async () => {
  const service = createIdentityService({ identityApi: { url: '' } });
  assert.equal(service.isConfigured(), false);

  const res = await service.consultarIdentidad({
    tipo_documento: 'RC',
    numero_documento: '1067890123',
  });
  assert.equal(res.httpStatus, 503);
  assert.equal(res.status, 'unavailable');
  assert.equal(res.configured, false);
  assert.equal(res.data, null);
});

test('IdentityService: authorized institutional API integration, OAuth2 token caching, minimization & error states', async (t) => {
  await t.test('Retrieves minimized identity, calculates age from birth date, and strips extraneous fields', async () => {
    let tokenCalls = 0;
    const mockFetch = async (url, opts) => {
      if (url === 'https://auth.entidad.gov.co/token') {
        tokenCalls += 1;
        return new Response(JSON.stringify({ access_token: 'tok-123', expires_in: 600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      assert.equal(opts.headers.Authorization, 'Bearer tok-123');
      return new Response(
        JSON.stringify({
          numero_documento: '1067890123',
          primer_nombre: 'Sofía',
          primer_apellido: 'Martínez',
          segundo_apellido: 'Gómez',
          fecha_nacimiento: '2020-05-15',
          sexo: 'Femenino',
          // Campos sensibles innecesarios que DEBEN descartarse
          puntaje_sisben: 'A2',
          direccion_privada: 'Calle Secreta 123',
          ingresos_hogar: 900000,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const service = createIdentityService({
      fetchImpl: mockFetch,
      identityApi: {
        url: 'https://api.entidad.gov.co/identidad/consulta',
        authType: 'oauth2_client_credentials',
        oauthTokenUrl: 'https://auth.entidad.gov.co/token',
        oauthClientId: 'cli',
        oauthClientSecret: 'sec',
      },
    });

    const r1 = await service.consultarIdentidad({ tipo_documento: 'RC', numero_documento: '1067890123' });
    assert.equal(r1.status, 'found');
    assert.equal(r1.message, 'Información encontrada correctamente.');
    assert.equal(r1.data.nombre_completo, 'Sofía Martínez Gómez');
    assert.equal(r1.data.fecha_nacimiento, '2020-05-15');
    assert.equal(r1.data.sexo, 'Niña');
    assert.equal(typeof r1.data.edad, 'number');
    // Verificar minimización estricta de datos (Ley 1581)
    assert.equal(r1.data.puntaje_sisben, undefined);
    assert.equal(r1.data.direccion_privada, undefined);
    assert.equal(r1.data.ingresos_hogar, undefined);

    // Segunda consulta debe reutilizar el token OAuth2 en caché
    await service.consultarIdentidad({ tipo_documento: 'RC', numero_documento: '1067890123' });
    assert.equal(tokenCalls, 1);
  });

  await t.test('Handles not_found (404), unavailable (503/timeout), and error (500)', async () => {
    const notFoundService = createIdentityService({
      fetchImpl: async () => new Response('{}', { status: 404 }),
      identityApi: { url: 'https://api.entidad.gov.co/consulta', authType: 'apikey', apiKey: 'k' },
    });
    const r404 = await notFoundService.consultarIdentidad({ tipo_documento: 'TI', numero_documento: '99999999' });
    assert.equal(r404.status, 'not_found');
    assert.equal(r404.message, 'Documento no encontrado.');

    const unavailableService = createIdentityService({
      fetchImpl: async () => new Response('Busy', { status: 503 }),
      identityApi: { url: 'https://api.entidad.gov.co/consulta', authType: 'apikey', apiKey: 'k' },
    });
    const r503 = await unavailableService.consultarIdentidad({ tipo_documento: 'TI', numero_documento: '99999999' });
    assert.equal(r503.status, 'unavailable');
    assert.equal(r503.message, 'Servicio temporalmente no disponible.');

    const errorService = createIdentityService({
      fetchImpl: async () => new Response('Bad', { status: 500 }),
      identityApi: { url: 'https://api.entidad.gov.co/consulta', authType: 'apikey', apiKey: 'k' },
    });
    const r500 = await errorService.consultarIdentidad({ tipo_documento: 'TI', numero_documento: '99999999' });
    assert.equal(r500.status, 'error');
    assert.equal(r500.message, 'No fue posible realizar la consulta.');
  });
});
