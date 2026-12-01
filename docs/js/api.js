/**
 * Cliente API oficial para Registro Navideño de Niños.
 *
 * REGLAS DE INTEGRIDAD Y SEGURIDAD:
 * - Todo registro, consulta, edición, control de entrega y eliminación se ejecuta
 *   exclusivamente contra Google Sheets (ya sea mediante el backend Node.js o
 *   mediante Google Apps Script autorizado en APPS_SCRIPT_URL).
 * - NUNCA utiliza localStorage como base de datos de producción.
 * - NUNCA valida credenciales en el navegador ni almacena claves privadas.
 * - Si Google Sheets no está conectado o responde con error, informa un mensaje
 *   claro y nunca simula una confirmación exitosa.
 */
(function () {
  const SESSION_TOKEN_KEY = 'rnav_bearer_token_v1';

  const cfg = window.NAVIDAD_CONFIG || {};
  const configuredApiBase = String(cfg.API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const configuredAppsScriptUrl = String(cfg.APPS_SCRIPT_URL || '').trim();

  const isLocalHost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '::1';

  const isStaticHost =
    window.location.protocol === 'file:' ||
    window.location.hostname.endsWith('github.io') ||
    window.location.hostname.endsWith('netlify.app') ||
    window.location.hostname.endsWith('vercel.app') ||
    window.location.hostname.endsWith('pages.dev');

  // Prioridad:
  // 1) Backend Node.js explícito (API_BASE_URL)
  // 2) Modo directo con Google Apps Script (APPS_SCRIPT_URL) en cualquier dominio público o hosting estático
  // 3) Mismo origen Node.js (cuando corre localmente desde Express)
  const useAppsScriptDirect =
    !configuredApiBase &&
    Boolean(configuredAppsScriptUrl) &&
    (!isLocalHost || cfg.FORCE_APPS_SCRIPT === true);
  const isUnconfiguredStaticHost = !configuredApiBase && !configuredAppsScriptUrl && isStaticHost;

  let ubicacionesCache = null;
  let municipioToDeptMap = null;
  let cordobaBarriosCache = null;
  let appsScriptRowsCache = null;
  let appsScriptRowsCacheAt = 0;
  const APPS_SCRIPT_CACHE_TTL_MS = 45000;

  function invalidateAppsScriptCache() {
    appsScriptRowsCache = null;
    appsScriptRowsCacheAt = 0;
  }

  function cleanText(value) {
    return String(value ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeText(value) {
    return cleanText(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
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
    if (configuredApiBase) {
      return `${configuredApiBase}${cleanPath}`;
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

  function ensureConnectionConfigured() {
    if (isUnconfiguredStaticHost) {
      throw makeHttpError(
        'Falta vincular la URL de Google Apps Script (APPS_SCRIPT_URL) o del servidor Node.js (API_BASE_URL) en docs/js/config.js para guardar directamente en Google Sheets. No se guardó ningún registro.',
        503,
        { code: 'BACKEND_NOT_CONFIGURED' }
      );
    }
  }

  async function loadUbicacionesStatic() {
    if (ubicacionesCache) return ubicacionesCache;
    const res = await fetch('./data/colombia-ubicaciones.json');
    if (!res.ok) throw new Error('No se pudieron cargar las ubicaciones de Colombia.');
    ubicacionesCache = await res.json();

    const map = new Map();
    const cordoba = ubicacionesCache.find((u) => normalizeText(u.departamento) === 'cordoba');
    if (cordoba) {
      for (const m of cordoba.municipios) {
        map.set(normalizeText(m), cordoba.departamento);
      }
    }
    for (const item of ubicacionesCache) {
      for (const m of item.municipios) {
        const key = normalizeText(m);
        if (!map.has(key)) map.set(key, item.departamento);
      }
    }
    municipioToDeptMap = map;
    return ubicacionesCache;
  }

  async function loadCordobaBarriosStatic() {
    if (cordobaBarriosCache) return cordobaBarriosCache;
    const res = await fetch('./data/cordoba-barrios.json?v=20261201g');
    if (!res.ok) throw new Error('No se pudo cargar el catálogo de barrios y veredas de Córdoba.');
    cordobaBarriosCache = await res.json();
    return cordobaBarriosCache;
  }

  function inferDepartamento(municipio, explicitDept) {
    if (explicitDept) return explicitDept;
    if (!municipioToDeptMap) return 'Córdoba';
    return municipioToDeptMap.get(normalizeText(municipio)) || 'Córdoba';
  }

  function enrichRecord(r) {
    if (!r) return null;
    return {
      ...r,
      departamento: inferDepartamento(r.municipio, r.departamento),
      estado_entrega: normalizeText(r.estado_entrega) === 'entregado' ? 'Entregado' : 'Pendiente',
      fecha_entrega: r.fecha_entrega || '',
      responsable_entrega: r.responsable_entrega || '',
    };
  }

  function computeStats(rows) {
    let de0a5 = 0;
    let de6a12 = 0;
    let pendientes = 0;
    let entregados = 0;
    for (const r of rows) {
      const edad = Number(r.edad);
      if (edad >= 0 && edad <= 5) de0a5 += 1;
      else if (edad >= 6 && edad <= 12) de6a12 += 1;

      if (r.estado_entrega === 'Entregado') entregados += 1;
      else pendientes += 1;
    }
    const total = rows.length;
    return {
      total,
      de0a5,
      de6a12,
      pendientes,
      entregados,
      porcentajeEntregados: total > 0 ? Math.round((entregados / total) * 100) : 0,
    };
  }

  function buildFilterOptions(rows) {
    const deptSet = new Set();
    const muniSet = new Set();
    const barrioSet = new Set();
    const munisByDept = new Map();

    for (const r of rows) {
      if (r.departamento) {
        deptSet.add(r.departamento);
        if (!munisByDept.has(r.departamento)) munisByDept.set(r.departamento, new Set());
        if (r.municipio) munisByDept.get(r.departamento).add(r.municipio);
      }
      if (r.municipio) muniSet.add(r.municipio);
      if (r.barrio_vereda) barrioSet.add(r.barrio_vereda);
    }

    const sortEs = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' });
    const municipiosPorDepartamento = {};
    for (const [dep, set] of munisByDept.entries()) {
      municipiosPorDepartamento[dep] = Array.from(set).sort(sortEs);
    }

    return {
      departamentos: Array.from(deptSet).sort(sortEs),
      municipios: Array.from(muniSet).sort(sortEs),
      municipiosPorDepartamento,
      barrios: Array.from(barrioSet).sort(sortEs),
    };
  }

  function applyFiltersAndSort(rows, filters = {}) {
    let result = rows.slice();
    const q = normalizeText(filters.search);
    if (q) {
      result = result.filter((r) => {
        const hay = normalizeText(
          `${r.nombre_nino} ${r.numero_documento} ${r.nombre_acudiente} ${r.barrio_vereda} ${r.municipio} ${r.telefono}`
        );
        return hay.includes(q);
      });
    }

    const edadFilter = cleanText(filters.edad);
    if (edadFilter === '0-5') {
      result = result.filter((r) => r.edad >= 0 && r.edad <= 5);
    } else if (edadFilter === '6-12') {
      result = result.filter((r) => r.edad >= 6 && r.edad <= 12);
    } else if (edadFilter !== '' && /^\d+$/.test(edadFilter)) {
      const exact = Number(edadFilter);
      result = result.filter((r) => Number(r.edad) === exact);
    }

    if (filters.sexo) {
      const target = normalizeText(filters.sexo);
      result = result.filter((r) => normalizeText(r.sexo) === target);
    }
    if (filters.departamento) {
      const target = normalizeText(filters.departamento);
      result = result.filter((r) => normalizeText(r.departamento) === target);
    }
    if (filters.municipio) {
      const target = normalizeText(filters.municipio);
      result = result.filter((r) => normalizeText(r.municipio) === target);
    }
    if (filters.barrio_vereda) {
      const target = normalizeText(filters.barrio_vereda);
      result = result.filter((r) => normalizeText(r.barrio_vereda) === target);
    }
    if (filters.estado_entrega) {
      const target = normalizeText(filters.estado_entrega);
      result = result.filter((r) => normalizeText(r.estado_entrega) === target);
    }

    const sort = cleanText(filters.sort || 'recientes');
    if (sort === 'nombre_asc') {
      result.sort((a, b) => a.nombre_nino.localeCompare(b.nombre_nino, 'es', { sensitivity: 'base' }));
    } else if (sort === 'nombre_desc') {
      result.sort((a, b) => b.nombre_nino.localeCompare(a.nombre_nino, 'es', { sensitivity: 'base' }));
    } else if (sort === 'edad_asc') {
      result.sort(
        (a, b) =>
          a.edad - b.edad || a.nombre_nino.localeCompare(b.nombre_nino, 'es', { sensitivity: 'base' })
      );
    } else if (sort === 'edad_desc') {
      result.sort(
        (a, b) =>
          b.edad - a.edad || a.nombre_nino.localeCompare(b.nombre_nino, 'es', { sensitivity: 'base' })
      );
    } else {
      result.sort((a, b) => String(b.fecha_registro || '').localeCompare(String(a.fecha_registro || '')));
    }

    return result;
  }

  function paginateRows(rows, pageRaw, pageSizeRaw) {
    const totalItems = rows.length;
    const pageSize = Math.min(Math.max(Number(pageSizeRaw) || 15, 1), 200);
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const page = Math.min(Math.max(Number(pageRaw) || 1, 1), totalPages);
    const start = (page - 1) * pageSize;
    return {
      items: rows.slice(start, start + pageSize),
      pagination: { page, pageSize, totalItems, totalPages },
    };
  }

  /**
   * Envía solicitud POST simple (sin preflight CORS) a Google Apps Script.
   */
  async function appsScriptRequest(action, payload = {}, { includeToken = true } = {}) {
    const bodyObj = {
      action,
      ...payload,
    };
    if (includeToken) {
      const token = getStoredToken();
      if (token) bodyObj.sessionToken = token;
    }

    let res;
    try {
      res = await fetch(configuredAppsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        credentials: 'omit',
        redirect: 'follow',
        body: JSON.stringify(bodyObj),
      });
    } catch {
      throw makeHttpError(
        'No fue posible conectar con Google Sheets (Apps Script). Verifique su conexión a internet e intente nuevamente; sus datos no se guardaron.',
        503,
        { code: 'NETWORK_ERROR' }
      );
    }

    let json = null;
    try {
      const rawText = await res.text();
      json = JSON.parse(rawText);
    } catch {
      throw makeHttpError(
        'Google Apps Script no devolvió una respuesta JSON válida. Verifique que la aplicación web esté implementada con acceso para "Cualquier usuario".',
        502,
        { code: 'INVALID_APPS_SCRIPT_RESPONSE' }
      );
    }

    const status = Number(json.status || (json.ok ? 200 : 500));
    if (status === 401) {
      setStoredToken('');
    }
    if (!json.ok) {
      throw makeHttpError(
        json.error || 'No fue posible completar la operación en Google Sheets.',
        status,
        {
          errors: json.errors,
          code: json.code,
          existingEntrega: json.existingEntrega,
        }
      );
    }

    return json;
  }

  /**
   * Envía solicitud al backend Node.js (mismo origen o API_BASE_URL).
   */
  async function backendRequest(endpointPath, options = {}) {
    ensureConnectionConfigured();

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

  window.NavidadAPI = {
    isValidBirthDate,
    isBackendConfigured() {
      return !isUnconfiguredStaticHost;
    },
    getMode() {
      if (useAppsScriptDirect) return 'apps-script';
      if (isUnconfiguredStaticHost) return 'unconfigured';
      return 'node-backend';
    },
    hasStoredSession() {
      return Boolean(getStoredToken());
    },
    invalidateCache() {
      invalidateAppsScriptCache();
    },
    getBackendUrl() {
      return configuredApiBase || configuredAppsScriptUrl || window.location.origin;
    },

    async checkHealth() {
      if (isUnconfiguredStaticHost) {
        return {
          ok: false,
          code: 'BACKEND_NOT_CONFIGURED',
          error:
            'Configure APPS_SCRIPT_URL o API_BASE_URL en docs/js/config.js para conectar con Google Sheets.',
        };
      }
      if (useAppsScriptDirect) {
        try {
          return await appsScriptRequest('health', {}, { includeToken: false });
        } catch (err) {
          return { ok: false, code: err.code || 'SERVICE_UNAVAILABLE', error: err.message };
        }
      }
      try {
        return await backendRequest('/api/health', { method: 'GET' });
      } catch (err) {
        return { ok: false, code: err.code || 'SERVICE_UNAVAILABLE', error: err.message };
      }
    },

    async getSession() {
      if (useAppsScriptDirect) {
        const token = getStoredToken();
        if (!token) {
          return {
            ok: true,
            authenticated: false,
            user: null,
            dbProvider: 'Google Sheets (REGISTRO_NAVIDAD)',
          };
        }
        return appsScriptRequest('session', {});
      }
      return backendRequest('/api/auth/session', { method: 'GET' });
    },

    async login(usuario, clave) {
      invalidateAppsScriptCache();
      if (useAppsScriptDirect) {
        const data = await appsScriptRequest(
          'login',
          { usuario, clave },
          { includeToken: false }
        );
        if (data && data.sessionToken) {
          setStoredToken(data.sessionToken);
        }
        return data;
      }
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
      invalidateAppsScriptCache();
      try {
        if (useAppsScriptDirect) {
          return await appsScriptRequest('logout', {});
        }
        return await backendRequest('/api/auth/logout', { method: 'POST' });
      } finally {
        setStoredToken('');
      }
    },

    async getUbicaciones() {
      if (isUnconfiguredStaticHost || useAppsScriptDirect) {
        const ubicaciones = await loadUbicacionesStatic();
        return { ubicaciones };
      }
      try {
        return await backendRequest('/api/ubicaciones', { method: 'GET' });
      } catch {
        const ubicaciones = await loadUbicacionesStatic();
        return { ubicaciones };
      }
    },

    async getCordobaBarrios() {
      try {
        return await loadCordobaBarriosStatic();
      } catch {
        return {};
      }
    },

    async listBarrios(params = {}) {
      if (isUnconfiguredStaticHost) {
        return { barrios: [] };
      }
      if (useAppsScriptDirect) {
        return appsScriptRequest(
          'barrios_list',
          {
            departamento: params.departamento || '',
            municipio: params.municipio || '',
          },
          { includeToken: false }
        );
      }
      return backendRequest(`/api/barrios${buildQuery(params)}`, { method: 'GET' });
    },

    async createBarrio(payload) {
      if (useAppsScriptDirect) {
        return appsScriptRequest('barrios_add', payload);
      }
      return backendRequest('/api/barrios', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async deleteBarrio(id) {
      if (useAppsScriptDirect) {
        return appsScriptRequest('barrios_delete', { id });
      }
      return backendRequest(`/api/barrios/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    async createNino(payload) {
      invalidateAppsScriptCache();
      if (useAppsScriptDirect) {
        const isAdminSession = Boolean(getStoredToken());
        const action = isAdminSession ? 'create' : 'public_create';
        const res = await appsScriptRequest(action, { data: payload }, { includeToken: isAdminSession });
        if (isAdminSession && res.record) {
          await loadUbicacionesStatic();
          res.record = enrichRecord(res.record);
        }
        return res;
      }
      return backendRequest('/api/ninos', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async lookupByDocumento(numeroDocumento) {
      const clean = String(numeroDocumento || '').replace(/\D+/g, '');
      if (!/^[0-9]{5,15}$/.test(clean)) {
        return { ok: true, found: false };
      }
      if (useAppsScriptDirect) {
        try {
          const res = await appsScriptRequest(
            'public_lookup',
            { numero_documento: clean },
            { includeToken: false }
          );
          if (res && res.found && res.record) {
            await loadUbicacionesStatic();
            res.record = enrichRecord(res.record);
          }
          return res || { ok: true, found: false };
        } catch (err) {
          // Degradación silenciosa si el Apps Script desplegado aún no se ha actualizado
          return { ok: false, found: false, error: err && err.message };
        }
      }
      try {
        return await backendRequest('/api/ninos/lookup', {
          method: 'POST',
          body: JSON.stringify({ numero_documento: clean }),
        });
      } catch (err) {
        return { ok: false, found: false, error: err && err.message };
      }
    },

    async publicUpdateNino(id, payload) {
      invalidateAppsScriptCache();
      if (useAppsScriptDirect) {
        return appsScriptRequest(
          'public_update',
          { id, data: payload },
          { includeToken: false }
        );
      }
      return backendRequest(`/api/ninos/public/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    async listNinos(filters = {}) {
      if (useAppsScriptDirect) {
        await loadUbicacionesStatic();
        const now = Date.now();
        const useCache =
          !filters.forceRefresh &&
          Array.isArray(appsScriptRowsCache) &&
          now - appsScriptRowsCacheAt < APPS_SCRIPT_CACHE_TTL_MS;

        let allRows;
        if (useCache) {
          allRows = appsScriptRowsCache;
        } else {
          const res = await appsScriptRequest('list', {});
          allRows = (res.registros || []).map(enrichRecord);
          appsScriptRowsCache = allRows;
          appsScriptRowsCacheAt = Date.now();
        }

        const stats = computeStats(allRows);
        const filterOptions = buildFilterOptions(allRows);
        const filtered = applyFiltersAndSort(allRows, filters);
        const { items, pagination } = paginateRows(filtered, filters.page, filters.pageSize);
        return {
          ok: true,
          registros: items,
          totalUnfiltered: allRows.length,
          stats,
          filterOptions,
          pagination,
        };
      }
      return backendRequest(`/api/ninos${buildQuery(filters)}`, { method: 'GET' });
    },

    async getNinoById(id) {
      if (useAppsScriptDirect) {
        await loadUbicacionesStatic();
        if (Array.isArray(appsScriptRowsCache)) {
          const cached = appsScriptRowsCache.find((r) => String(r.id) === String(id));
          if (cached) return { ok: true, record: cached };
        }
        const res = await appsScriptRequest('get', { id });
        return { ok: true, record: enrichRecord(res.record) };
      }
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}`, { method: 'GET' });
    },

    async updateNino(id, payload) {
      invalidateAppsScriptCache();
      if (useAppsScriptDirect) {
        await loadUbicacionesStatic();
        const res = await appsScriptRequest('update', { id, data: payload });
        return {
          ...res,
          record: enrichRecord(res.record),
        };
      }
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    async updateEntrega(id, payload) {
      invalidateAppsScriptCache();
      if (useAppsScriptDirect) {
        await loadUbicacionesStatic();
        const res = await appsScriptRequest('deliver', {
          id,
          estado_entrega: payload.estado_entrega,
          responsable_entrega: payload.responsable_entrega,
          confirmar_cambio: Boolean(payload.confirmar_cambio),
        });
        return {
          ...res,
          record: enrichRecord(res.record),
        };
      }
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}/entrega`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    async deleteNino(id) {
      invalidateAppsScriptCache();
      if (useAppsScriptDirect) {
        return appsScriptRequest('delete', { id });
      }
      return backendRequest(`/api/ninos/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },

    async exportExcel(filters = {}) {
      ensureConnectionConfigured();

      if (useAppsScriptDirect) {
        await loadUbicacionesStatic();
        let allRows = appsScriptRowsCache;
        if (!Array.isArray(allRows) || Date.now() - appsScriptRowsCacheAt >= APPS_SCRIPT_CACHE_TTL_MS) {
          const res = await appsScriptRequest('list', {});
          allRows = (res.registros || []).map(enrichRecord);
          appsScriptRowsCache = allRows;
          appsScriptRowsCacheAt = Date.now();
        }
        const stats = computeStats(allRows);
        const filtered = applyFiltersAndSort(allRows, filters);
        if (!window.NavidadXlsx || typeof window.NavidadXlsx.downloadNinosXlsx !== 'function') {
          throw makeHttpError('El generador de Excel no está disponible.', 500);
        }
        window.NavidadXlsx.downloadNinosXlsx(filtered, stats);
        return;
      }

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
