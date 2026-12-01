/**
 * Cliente API oficial para Registro Navideño de Niños.
 *
 * REGLAS DE INTEGRIDAD Y SEGURIDAD:
 * - Todo registro, consulta, edición, control de entrega y eliminación se ejecuta
 *   exclusivamente contra el backend Node.js autorizado conectado a Google Sheets.
 * - NUNCA utiliza localStorage como base de datos de producción.
 * - NUNCA valida credenciales en el navegador ni almacena claves privadas.
 * - Si el servidor o Google Sheets no están disponibles, informa un error claro
 *   y nunca simula una confirmación exitosa.
 */
(function () {
  const SESSION_TOKEN_KEY = 'rnav_bearer_token_v1';
  const configuredBase = String(
    (window.NAVIDAD_CONFIG && window.NAVIDAD_CONFIG.API_BASE_URL) || ''
  )
    .trim()
    .replace(/\/+$/, '');

  const isStaticHostWithoutBackend =
    !configuredBase &&
    (window.location.protocol === 'file:' || window.location.hostname.endsWith('github.io'));

  let ubicacionesCache = null;

  function cleanText(value) {
    return String(value ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isValidBirthDate(fechaStr) {
    const cleaned = cleanText(fechaStr);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;

    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
      return false;
    }

    const now = new Date();
    const ry = now.getFullYear();
    const rm = now.getMonth() + 1;
    const rd = now.getDate();
    if (year > ry || (year === ry && month > rm) || (year === ry && month === rm && day > rd)) {
      return false;
    }

    return year >= ry - 120;
  }

  function makeHttpError(message, status = 500, extra = {}) {
    const err = new Error(message);
    err.status = status;
    Object.assign(err, extra);
    return err;
  }

  function getStoredToken() {
    try {
      return sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  function setStoredToken(token) {
    try {
      if (token) sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      else sessionStorage.removeItem(SESSION_TOKEN_KEY);
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }

  function resolveApiUrl(endpointPath) {
    const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
    if (configuredBase) {
      return `${configuredBase}${cleanPath}`;
    }
    return `.${cleanPath}`;
  }

  function buildQuery(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        qs.set(key, String(val).trim());
      }
    });
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  function ensureBackendConfigured() {
    if (isStaticHostWithoutBackend) {
      throw makeHttpError(
        'El servidor conectado a Google Sheets aún no está vinculado a esta página pública (configure API_BASE_URL en docs/js/config.js con la URL de su backend Node.js desplegado). No se guardó ningún registro.',
        503,
        { code: 'BACKEND_NOT_CONFIGURED' }
      );
    }
  }

  async function backendRequest(endpointPath, options = {}) {
    ensureBackendConfigured();

    const headers = {
      Accept: 'application/json',
      ...(options.headers || {}),
    };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let res;
    try {
      res = await fetch(resolveApiUrl(endpointPath), {
        credentials: 'include',
        ...options,
        headers,
      });
    } catch {
      throw makeHttpError(
        'No fue posible conectar con el servidor de registro (Google Sheets). Verifique su conexión a internet e intente nuevamente; sus datos no se guardaron.',
        503,
        { code: 'NETWORK_ERROR' }
      );
    }

    let body = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      body = await res.json();
    }

    if (res.status === 401) {
      setStoredToken('');
    }

    if (!res.ok) {
      const msg =
        (body && body.error) ||
        (res.status >= 500
          ? 'Error de comunicación con Google Sheets. No se pudo confirmar el guardado; intente nuevamente.'
          : 'No fue posible completar la solicitud.');
      throw makeHttpError(msg, res.status, {
        errors: body && body.errors,
        code: body && body.code,
        existingEntrega: body && body.existingEntrega,
      });
    }

    return body;
  }

  async function loadUbicacionesStaticFallback() {
    if (ubicacionesCache) return ubicacionesCache;
    const res = await fetch('./data/colombia-ubicaciones.json');
    if (!res.ok) throw new Error('No se pudieron cargar las ubicaciones de Colombia.');
    ubicacionesCache = await res.json();
    return ubicacionesCache;
  }

  window.NavidadAPI = {
    isValidBirthDate,
    isBackendConfigured() {
      return !isStaticHostWithoutBackend;
    },
    getBackendUrl() {
      return configuredBase || window.location.origin;
    },

    async checkHealth() {
      if (isStaticHostWithoutBackend) {
        return {
          ok: false,
          code: 'BACKEND_NOT_CONFIGURED',
          error:
            'Esta vista estática aún no está conectada a un backend Node.js desplegado (configure API_BASE_URL en docs/js/config.js).',
        };
      }
      try {
        return await backendRequest('/api/health', { method: 'GET' });
      } catch (err) {
        return {
          ok: false,
          code: err.code || 'SERVICE_UNAVAILABLE',
          error: err.message,
        };
      }
    },

    async getSession() {
      return backendRequest('/api/auth/session', { method: 'GET' });
    },

    async login(usuario, clave) {
      const data = await backendRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ usuario, clave }),
      });
      if (data && data.sessionToken) {
        setStoredToken(data.sessionToken);
      }
      return data;
    },

    async logout() {
      try {
        return await backendRequest('/api/auth/logout', { method: 'POST' });
      } finally {
        setStoredToken('');
      }
    },

    async getUbicaciones() {
      if (isStaticHostWithoutBackend) {
        const ubicaciones = await loadUbicacionesStaticFallback();
        return { ubicaciones };
      }
      try {
        return await backendRequest('/api/ubicaciones', { method: 'GET' });
      } catch {
        const ubicaciones = await loadUbicacionesStaticFallback();
        return { ubicaciones };
      }
    },

    async listBarrios(params = {}) {
      if (isStaticHostWithoutBackend) {
        return { barrios: [] };
      }
      return backendRequest(`/api/barrios${buildQuery(params)}`, { method: 'GET' });
    },

    async createBarrio(payload) {
      return backendRequest('/api/barrios', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async deleteBarrio(id) {
      return backendRequest(`/api/barrios/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    async createNino(payload) {
      return backendRequest('/api/ninos', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async listNinos(filters = {}) {
      return backendRequest(`/api/ninos${buildQuery(filters)}`, { method: 'GET' });
    },

    async getNinoById(id) {
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}`, { method: 'GET' });
    },

    async updateNino(id, payload) {
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    async updateEntrega(id, payload) {
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}/entrega`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    async deleteNino(id) {
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    async exportExcel(filters = {}) {
      ensureBackendConfigured();
      const headers = {};
      const token = getStoredToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(resolveApiUrl(`/api/ninos/export/excel${buildQuery(filters)}`), {
        method: 'GET',
        credentials: 'include',
        headers,
      });

      if (res.status === 401) {
        setStoredToken('');
        throw makeHttpError('Sesión expirada. Inicie sesión nuevamente para exportar.', 401);
      }
      if (!res.ok) {
        let msg = 'No fue posible exportar el archivo Excel desde Google Sheets.';
        try {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const j = await res.json();
            if (j && j.error) msg = j.error;
          }
        } catch {
          // ignore
        }
        throw makeHttpError(msg, res.status);
      }

      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const fileMatch = /filename="([^"]+)"/.exec(disp);
      const dateSlug = new Date().toISOString().slice(0, 10);
      const filename = fileMatch ? fileMatch[1] : `Registro_Navideno_Ninos_${dateSlug}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    },
  };
})();
