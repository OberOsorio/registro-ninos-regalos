const config = require('../config');
const {
  cleanText,
  cleanDigits,
  calcularEdadDesdeFecha,
  normalizarSexoExterno,
} = require('../validation');

/**
 * Servicio backend de consulta de identidad a través de una API institucional autorizada.
 *
 * IMPORTANTE:
 * - Ventanilla Social del DNP (ventanillasocial.dnp.gov.co) NO expone una API pública abierta
 *   para obtener nombres, fechas de nacimiento o sexo de menores de edad.
 * - Este módulo NO inventa endpoints, NO simula resultados ni evade controles de seguridad.
 * - Únicamente realiza consultas cuando existe una integración institucional autorizada
 *   configurada explícitamente mediante variables de entorno del servidor (`IDENTITY_API_URL`).
 * - Minimiza datos (Ley 1581 de 2012): solo extrae los campos estrictamente requeridos
 *   y descarta la respuesta completa del servicio externo.
 */
function createIdentityService(customOptions = {}) {
  const settings = { ...config.identityApi, ...(customOptions.identityApi || {}) };
  const fetchFn = customOptions.fetchImpl || globalThis.fetch;

  let oauthCache = {
    accessToken: null,
    expiresAt: 0,
  };

  function isConfigured() {
    return Boolean(settings.url && /^https?:\/\//i.test(settings.url));
  }

  async function resolveAuthHeaders(signal) {
    const headers = {};
    const authType = (settings.authType || 'bearer').toLowerCase();

    if (authType === 'apikey') {
      if (!settings.apiKey) {
        throw Object.assign(new Error('Credenciales de API institucional incompletas.'), {
          code: 'MISCONFIGURED',
        });
      }
      headers[settings.apiKeyHeader || 'x-api-key'] = settings.apiKey;
      return headers;
    }

    if (authType === 'oauth2_client_credentials') {
      if (oauthCache.accessToken && Date.now() < oauthCache.expiresAt - 30000) {
        headers.Authorization = `Bearer ${oauthCache.accessToken}`;
        return headers;
      }

      if (!settings.oauthTokenUrl || !settings.oauthClientId || !settings.oauthClientSecret) {
        throw Object.assign(new Error('Credenciales OAuth2 institucionales incompletas.'), {
          code: 'MISCONFIGURED',
        });
      }

      const form = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: settings.oauthClientId,
        client_secret: settings.oauthClientSecret,
      });
      if (settings.oauthScope) form.set('scope', settings.oauthScope);

      const tokenRes = await fetchFn(settings.oauthTokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: form.toString(),
        signal,
      });

      if (!tokenRes.ok) {
        throw Object.assign(new Error('No fue posible autenticar ante el servicio institucional.'), {
          code: 'UPSTREAM_UNAVAILABLE',
        });
      }

      const tokenJson = await tokenRes.json();
      if (!tokenJson || !tokenJson.access_token) {
        throw Object.assign(new Error('Respuesta de autenticación institucional inválida.'), {
          code: 'UPSTREAM_ERROR',
        });
      }

      const expiresInSec = Number(tokenJson.expires_in) || 300;
      oauthCache = {
        accessToken: String(tokenJson.access_token),
        expiresAt: Date.now() + expiresInSec * 1000,
      };
      headers.Authorization = `Bearer ${oauthCache.accessToken}`;
      return headers;
    }

    // Default: bearer token estático si está definido
    if (settings.token) {
      headers.Authorization = `Bearer ${settings.token}`;
    }
    return headers;
  }

  /**
   * Extrae y valida únicamente los campos autorizados descartando el resto del payload externo.
   */
  function extractMinimizedIdentity(rawBody, fallbackDocNumber) {
    if (!rawBody || typeof rawBody !== 'object') return null;

    const src =
      rawBody.data && typeof rawBody.data === 'object'
        ? rawBody.data
        : rawBody.persona && typeof rawBody.persona === 'object'
        ? rawBody.persona
        : rawBody;

    const nombreDirecto = cleanText(
      src.nombre_completo || src.nombreCompleto || src.nombre || src.fullName || ''
    );
    const nombrePartes = [
      src.primer_nombre || src.primerNombre || src.nombres,
      src.segundo_nombre || src.segundoNombre,
      src.primer_apellido || src.primerApellido || src.apellidos,
      src.segundo_apellido || src.segundoApellido,
    ]
      .map((p) => cleanText(p))
      .filter(Boolean)
      .join(' ');

    const nombre_completo = (nombreDirecto || nombrePartes).slice(0, 140);
    if (!nombre_completo) return null;

    const numero_documento =
      cleanDigits(src.numero_documento || src.numeroDocumento || src.documento) ||
      fallbackDocNumber;

    const rawFecha = cleanText(
      src.fecha_nacimiento || src.fechaNacimiento || src.birthDate || ''
    ).slice(0, 10);

    let fecha_nacimiento = null;
    let edad = null;

    if (rawFecha) {
      const edadCalculada = calcularEdadDesdeFecha(rawFecha);
      if (edadCalculada !== null) {
        fecha_nacimiento = rawFecha;
        edad = edadCalculada;
      }
    }

    if (edad === null && src.edad !== undefined && src.edad !== null && src.edad !== '') {
      const parsedAge = Number(src.edad);
      if (Number.isInteger(parsedAge) && parsedAge >= 0 && parsedAge <= 120) {
        edad = parsedAge;
      }
    }

    const sexo = normalizarSexoExterno(src.sexo || src.genero || src.gender || '');

    // Minimización estricta: únicamente se devuelven los 5 atributos necesarios
    return {
      numero_documento,
      nombre_completo,
      fecha_nacimiento,
      edad,
      sexo: sexo || null,
    };
  }

  async function consultarIdentidad({ tipo_documento, numero_documento }) {
    if (!isConfigured()) {
      return {
        httpStatus: 503,
        status: 'unavailable',
        configured: false,
        message:
          'Servicio temporalmente no disponible. La consulta automática con Ventanilla Social / DNP requiere una API institucional autorizada; complete los datos manualmente.',
        data: null,
      };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), settings.timeoutMs);

    try {
      const authHeaders = await resolveAuthHeaders(controller.signal);
      const headers = {
        Accept: 'application/json',
        ...authHeaders,
      };

      let targetUrl = settings.url;
      const fetchOptions = {
        method: settings.method === 'GET' ? 'GET' : 'POST',
        headers,
        signal: controller.signal,
      };

      if (fetchOptions.method === 'GET') {
        const urlObj = new URL(settings.url);
        urlObj.searchParams.set('tipo_documento', tipo_documento);
        urlObj.searchParams.set('numero_documento', numero_documento);
        targetUrl = urlObj.toString();
      } else {
        headers['Content-Type'] = 'application/json';
        fetchOptions.body = JSON.stringify({ tipo_documento, numero_documento });
      }

      const response = await fetchFn(targetUrl, fetchOptions);

      if (response.status === 404) {
        return {
          httpStatus: 404,
          status: 'not_found',
          configured: true,
          message: 'Documento no encontrado.',
          data: null,
        };
      }

      if (response.status === 429 || response.status === 502 || response.status === 503 || response.status === 504) {
        return {
          httpStatus: 503,
          status: 'unavailable',
          configured: true,
          message: 'Servicio temporalmente no disponible.',
          data: null,
        };
      }

      if (!response.ok) {
        return {
          httpStatus: 502,
          status: 'error',
          configured: true,
          message: 'No fue posible realizar la consulta.',
          data: null,
        };
      }

      let json = null;
      try {
        json = await response.json();
      } catch {
        return {
          httpStatus: 502,
          status: 'error',
          configured: true,
          message: 'No fue posible realizar la consulta.',
          data: null,
        };
      }

      if (json && (json.encontrado === false || json.found === false)) {
        return {
          httpStatus: 404,
          status: 'not_found',
          configured: true,
          message: 'Documento no encontrado.',
          data: null,
        };
      }

      const minimized = extractMinimizedIdentity(json, numero_documento);
      if (!minimized) {
        return {
          httpStatus: 404,
          status: 'not_found',
          configured: true,
          message: 'Documento no encontrado.',
          data: null,
        };
      }

      return {
        httpStatus: 200,
        status: 'found',
        configured: true,
        message: 'Información encontrada correctamente.',
        data: minimized,
      };
    } catch (err) {
      if (err.name === 'AbortError' || err.code === 'UPSTREAM_UNAVAILABLE' || err.code === 'MISCONFIGURED') {
        return {
          httpStatus: 503,
          status: 'unavailable',
          configured: err.code !== 'MISCONFIGURED',
          message: 'Servicio temporalmente no disponible.',
          data: null,
        };
      }
      return {
        httpStatus: 502,
        status: 'error',
        configured: true,
        message: 'No fue posible realizar la consulta.',
        data: null,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return {
    isConfigured,
    consultarIdentidad,
  };
}

module.exports = { createIdentityService };
