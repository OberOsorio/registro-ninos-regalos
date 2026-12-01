(function () {
  const STORAGE_KEYS = {
    ninos: 'rnav_ninos_navidad_v1',
    barrios: 'rnav_barrios_config_v1',
    session: 'rnav_gh_session_v1',
  };

  // Hash SHA-256 de las credenciales en modo estático (nunca texto plano en la interfaz)
  const STATIC_AUTH_HASH = '2d809603ca0bb5d0c487827613811cd840052df58caaf956c0a24b0cfde6452e';
  const TIPOS_DOC_VALIDOS = new Set(['RC', 'TI', 'NUIP', 'PPT', 'CE', 'PAS']);

  let modePromise = null;
  let ubicacionesCache = null;

  function buildQuery(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        qs.set(key, String(value).trim());
      }
    });
    const str = qs.toString();
    return str ? `?${str}` : '';
  }

  function normalizeText(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanText(value) {
    return String(value ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanDigits(value) {
    return String(value ?? '').replace(/\D+/g, '');
  }

  function calcularEdadDesdeFecha(fechaStr) {
    const cleaned = cleanText(fechaStr);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;

    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
      return null;
    }

    const now = new Date();
    const ry = now.getFullYear();
    const rm = now.getMonth() + 1;
    const rd = now.getDate();
    if (year > ry || (year === ry && month > rm) || (year === ry && month === rm && day > rd)) {
      return null;
    }

    let age = ry - year;
    if (rm < month || (rm === month && rd < day)) age -= 1;
    return age >= 0 && age <= 120 ? age : null;
  }

  function makeHttpError(message, status = 400, errors = null) {
    const err = new Error(message);
    err.status = status;
    err.errors = errors;
    return err;
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  async function sha256Hex(text) {
    const data = new TextEncoder().encode(text);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function detectMode() {
    if (modePromise) return modePromise;

    modePromise = (async () => {
      if (
        window.location.protocol === 'file:' ||
        window.location.hostname.endsWith('github.io')
      ) {
        return 'static';
      }

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1600);
        const res = await fetch('./api/health', {
          method: 'GET',
          credentials: 'same-origin',
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const data = await res.json();
            if (data && data.ok) return 'backend';
          }
        }
      } catch {
        // Sin servidor Node activo: activar modo estático persistente
      }
      return 'static';
    })();

    return modePromise;
  }

  async function backendRequest(path, options = {}) {
    const response = await fetch(path, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });

    let body = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      body = await response.json();
    } else {
      body = await response.text();
    }

    if (!response.ok) {
      throw makeHttpError(
        (body && body.error) || (body && body.message) || 'Error en la comunicación con el servidor.',
        response.status,
        (body && body.errors) || null
      );
    }

    return body;
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function requireStaticAuth() {
    const raw = sessionStorage.getItem(STORAGE_KEYS.session);
    if (!raw) {
      throw makeHttpError(
        'Acceso restringido. Inicie sesión para consultar o gestionar los registros.',
        401
      );
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw makeHttpError('Sesión inválida. Inicie sesión nuevamente.', 401);
    }
  }

  async function loadStaticUbicaciones() {
    if (ubicacionesCache) return ubicacionesCache;
    const res = await fetch('./data/colombia-ubicaciones.json');
    if (!res.ok) {
      throw makeHttpError('No se pudo cargar el listado de departamentos y municipios.', 500);
    }
    ubicacionesCache = await res.json();
    return ubicacionesCache;
  }

  function computeStats(rows) {
    let de0a5 = 0;
    let de6a11 = 0;
    let de12 = 0;
    for (const r of rows) {
      if (r.edad >= 0 && r.edad <= 5) de0a5 += 1;
      else if (r.edad >= 6 && r.edad <= 11) de6a11 += 1;
      else if (r.edad === 12) de12 += 1;
    }
    return { total: rows.length, de0a5, de6a11, de12 };
  }

  function computeFilterOptions(rows) {
    return {
      departamentos: [...new Set(rows.map((r) => r.departamento))].sort((a, b) =>
        a.localeCompare(b, 'es')
      ),
      municipios: [...new Set(rows.map((r) => r.municipio))].sort((a, b) =>
        a.localeCompare(b, 'es')
      ),
      barrios: [...new Set(rows.map((r) => r.barrio_vereda))].sort((a, b) =>
        a.localeCompare(b, 'es')
      ),
    };
  }

  function filterStaticRows(rows, filters = {}) {
    let result = [...rows].sort((a, b) =>
      String(b.fecha_registro).localeCompare(String(a.fecha_registro))
    );

    if (filters.search && filters.search.trim()) {
      const q = normalizeText(filters.search);
      result = result.filter(
        (r) =>
          normalizeText(r.nombre_nino).includes(q) ||
          normalizeText(r.nombre_acudiente).includes(q) ||
          String(r.numero_documento || '').includes(q)
      );
    }

    if (filters.edad !== undefined && filters.edad !== '' && filters.edad !== null) {
      const ef = String(filters.edad).trim();
      if (ef === '0-5') result = result.filter((r) => r.edad >= 0 && r.edad <= 5);
      else if (ef === '6-11') result = result.filter((r) => r.edad >= 6 && r.edad <= 11);
      else if (ef === '12') result = result.filter((r) => r.edad === 12);
      else {
        const exact = Number(ef);
        if (Number.isInteger(exact)) result = result.filter((r) => r.edad === exact);
      }
    }

    if (filters.sexo && filters.sexo.trim()) {
      result = result.filter((r) => r.sexo === filters.sexo.trim());
    }

    if (filters.departamento && filters.departamento.trim()) {
      result = result.filter((r) => r.departamento === filters.departamento.trim());
    }

    if (filters.municipio && filters.municipio.trim()) {
      result = result.filter((r) => r.municipio === filters.municipio.trim());
    }

    if (filters.barrio_vereda && filters.barrio_vereda.trim()) {
      const target = normalizeText(filters.barrio_vereda);
      result = result.filter((r) => normalizeText(r.barrio_vereda) === target);
    }

    return result;
  }

  function validateStaticNino(raw = {}) {
    const errors = {};
    const tipo_documento = cleanText(raw.tipo_documento).toUpperCase();
    const numero_documento = cleanDigits(raw.numero_documento);
    const nombre_nino = cleanText(raw.nombre_nino);
    const fechaNacimientoRaw = cleanText(raw.fecha_nacimiento);
    let fecha_nacimiento = '';
    let edad = raw.edad === '' || raw.edad === null || raw.edad === undefined ? NaN : Number(raw.edad);
    const sexo = cleanText(raw.sexo);
    const departamento = cleanText(raw.departamento);
    const municipio = cleanText(raw.municipio);
    const barrio_vereda = cleanText(raw.barrio_vereda);
    const nombre_acudiente = cleanText(raw.nombre_acudiente);
    const telefono = cleanDigits(raw.telefono);
    const observaciones = cleanText(raw.observaciones).slice(0, 500);
    const autorizacion_datos = raw.autorizacion_datos === true;

    if (!TIPOS_DOC_VALIDOS.has(tipo_documento))
      errors.tipo_documento = 'Seleccione un tipo de documento válido.';
    if (!/^[0-9]{5,15}$/.test(numero_documento))
      errors.numero_documento = 'Ingrese un número de documento numérico válido (5 a 15 dígitos).';
    if (nombre_nino.length < 2) errors.nombre_nino = 'Ingrese el nombre completo del niño.';

    if (fechaNacimientoRaw) {
      const calc = calcularEdadDesdeFecha(fechaNacimientoRaw);
      if (calc === null) {
        errors.fecha_nacimiento = 'Ingrese una fecha de nacimiento válida (no futura).';
      } else {
        fecha_nacimiento = fechaNacimientoRaw;
        edad = calc;
      }
    }

    if (!Number.isInteger(edad) || edad < 0 || edad > 12)
      errors.edad = 'La edad permitida para el registro es de 0 a 12 años.';
    if (!['Niño', 'Niña'].includes(sexo))
      errors.sexo = 'Seleccione si es Niño o Niña.';
    if (!departamento) errors.departamento = 'Seleccione un departamento.';
    if (!municipio) errors.municipio = 'Seleccione un municipio.';
    if (barrio_vereda.length < 2)
      errors.barrio_vereda = 'Ingrese o seleccione el barrio, corregimiento o vereda.';
    if (nombre_acudiente.length < 2)
      errors.nombre_acudiente = 'Ingrese el nombre del padre, madre o acudiente.';
    if (!/^[0-9]{7,15}$/.test(telefono))
      errors.telefono = 'Ingrese un número de contacto numérico válido (7 a 15 dígitos).';
    if (!autorizacion_datos)
      errors.autorizacion_datos =
        'Se requiere la autorización del padre, madre o acudiente conforme a la Ley 1581 de 2012.';

    if (Object.keys(errors).length > 0) {
      throw makeHttpError(
        'Por favor complete correctamente todos los campos obligatorios.',
        400,
        errors
      );
    }

    return {
      tipo_documento,
      numero_documento,
      nombre_nino,
      fecha_nacimiento,
      edad,
      sexo,
      departamento,
      municipio,
      barrio_vereda,
      nombre_acudiente,
      telefono,
      observaciones,
      autorizacion_datos: true,
      clave_duplicado_doc: `${tipo_documento}|${numero_documento}`,
      clave_duplicado_tel: `${normalizeText(nombre_nino)}|${telefono}`,
      clave_duplicado_acu: `${normalizeText(nombre_nino)}|${normalizeText(nombre_acudiente)}`,
    };
  }

  function formatDateColombia(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return String(isoString);
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  }

  function exportStaticExcel(filters = {}) {
    requireStaticAuth();
    const allRows = readJson(STORAGE_KEYS.ninos, []);
    const registros = filterStaticRows(allRows, filters);
    const stats = computeStats(allRows);
    const dateSlug = new Date().toISOString().slice(0, 10);

    const headers = [
      'N.°',
      'Tipo doc.',
      'Documento',
      'Nombre del niño',
      'Fecha nacimiento',
      'Edad',
      'Sexo',
      'Departamento',
      'Municipio',
      'Barrio, corregimiento o vereda',
      'Nombre del acudiente',
      'Teléfono',
      'Observaciones',
      'Fecha de registro',
    ];

    const dataRows = registros.map((nino, idx) => [
      idx + 1,
      nino.tipo_documento || '',
      nino.numero_documento || '',
      nino.nombre_nino,
      nino.fecha_nacimiento || '',
      `${nino.edad} ${nino.edad === 1 ? 'año' : 'años'}`,
      nino.sexo,
      nino.departamento,
      nino.municipio,
      nino.barrio_vereda,
      nino.nombre_acudiente,
      nino.telefono,
      nino.observaciones || '',
      formatDateColombia(nino.fecha_registro),
    ]);

    if (window.XLSX) {
      const sheetData = [
        ['REGISTRO NAVIDEÑO DE NIÑOS — LISTADO DE ENTREGA DE REGALOS'],
        [
          `Exportado: ${formatDateColombia(new Date().toISOString())} | ` +
            `Registros en archivo: ${registros.length} | ` +
            `Total general: ${stats.total} (0-5 años: ${stats.de0a5} · 6-11 años: ${stats.de6a11} · 12 años: ${stats.de12})`,
        ],
        [],
        headers,
        ...dataRows,
      ];

      const ws = window.XLSX.utils.aoa_to_sheet(sheetData);
      ws['!cols'] = [
        { wch: 6 },
        { wch: 10 },
        { wch: 15 },
        { wch: 28 },
        { wch: 15 },
        { wch: 10 },
        { wch: 10 },
        { wch: 18 },
        { wch: 18 },
        { wch: 24 },
        { wch: 26 },
        { wch: 15 },
        { wch: 28 },
        { wch: 22 },
      ];
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, 'Niños Registrados');
      window.XLSX.writeFile(wb, `Registro_Navideno_Ninos_${dateSlug}.xlsx`);
      return;
    }

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvLines = [headers.map(escapeCsv).join(','), ...dataRows.map((r) => r.map(escapeCsv).join(','))];
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Registro_Navideno_Ninos_${dateSlug}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.NavidadAPI = {
    calcularEdadDesdeFecha,

    async getSession() {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest('./api/auth/session', { method: 'GET' });
      }
      const raw = sessionStorage.getItem(STORAGE_KEYS.session);
      if (!raw) {
        return { authenticated: false, provider: 'github-pages' };
      }
      const session = JSON.parse(raw);
      return {
        authenticated: true,
        user: session.user,
        role: 'coordinador',
        provider: 'github-pages',
      };
    },

    async login(usuario, clave) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest('./api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ usuario, clave }),
        });
      }
      const candidateHash = await sha256Hex(`${String(usuario || '').trim()}:${String(clave || '')}`);
      if (candidateHash !== STATIC_AUTH_HASH) {
        throw makeHttpError('Usuario o contraseña incorrectos.', 401);
      }
      const session = { user: String(usuario).trim(), role: 'coordinador', iat: Date.now() };
      sessionStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
      return {
        authenticated: true,
        user: session.user,
        role: session.role,
        provider: 'github-pages',
        message: '¡Bienvenido al panel de registrados!',
      };
    },

    async logout() {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest('./api/auth/logout', { method: 'POST' });
      }
      sessionStorage.removeItem(STORAGE_KEYS.session);
      return { authenticated: false, message: 'Sesión cerrada correctamente.' };
    },

    async getUbicaciones() {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest('./api/ubicaciones', { method: 'GET' });
      }
      const ubicaciones = await loadStaticUbicaciones();
      return { ubicaciones };
    },

    async listBarrios(params = {}) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest(`./api/barrios${buildQuery(params)}`, { method: 'GET' });
      }
      const all = readJson(STORAGE_KEYS.barrios, []).sort((a, b) =>
        a.nombre.localeCompare(b.nombre, 'es')
      );
      const departamento = String(params.departamento || '').trim();
      const municipio = String(params.municipio || '').trim();
      if (!departamento && !municipio) return { barrios: all };

      const barrios = all.filter((item) => {
        const isGlobal = !item.departamento && !item.municipio;
        const matchesDeptoOnly = item.departamento === departamento && !item.municipio;
        const matchesExact = item.departamento === departamento && item.municipio === municipio;
        return isGlobal || matchesDeptoOnly || matchesExact;
      });
      return { barrios };
    },

    async createBarrio(payload) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest('./api/barrios', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      requireStaticAuth();
      const nombre = cleanText(payload.nombre);
      const departamento = cleanText(payload.departamento);
      const municipio = departamento ? cleanText(payload.municipio) : '';
      if (nombre.length < 2) {
        throw makeHttpError('Ingrese el nombre del barrio, corregimiento o vereda.', 400);
      }

      const all = readJson(STORAGE_KEYS.barrios, []);
      const norm = normalizeText(nombre);
      const dup = all.find(
        (b) =>
          b.departamento === departamento &&
          b.municipio === municipio &&
          b.nombre_normalizado === norm
      );
      if (dup) {
        throw makeHttpError(`"${nombre}" ya está en la lista configurable.`, 409);
      }

      const created = {
        id: generateId(),
        departamento,
        municipio,
        nombre,
        nombre_normalizado: norm,
        fecha_creacion: new Date().toISOString(),
      };
      all.push(created);
      writeJson(STORAGE_KEYS.barrios, all);
      return {
        barrio: created,
        message: `"${created.nombre}" agregado a la lista configurable.`,
      };
    },

    async deleteBarrio(id) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest(`./api/barrios/${encodeURIComponent(id)}`, { method: 'DELETE' });
      }
      requireStaticAuth();
      const all = readJson(STORAGE_KEYS.barrios, []);
      const idx = all.findIndex((b) => b.id === id);
      if (idx === -1) throw makeHttpError('No se encontró la ubicación configurada.', 404);
      const [deleted] = all.splice(idx, 1);
      writeJson(STORAGE_KEYS.barrios, all);
      return { deleted, message: `"${deleted.nombre}" eliminado de la lista configurable.` };
    },

    /**
     * Consulta automática de identidad contra el backend autorizado.
     * Nunca simula resultados ni evade controles si no existe API institucional autorizada.
     */
    async consultarIdentidad({ tipo_documento, numero_documento, autorizacion_datos, signal }) {
      const mode = await detectMode();
      if (mode === 'static') {
        return {
          status: 'unavailable',
          configured: false,
          message:
            'Servicio temporalmente no disponible. La consulta automática con Ventanilla Social / DNP requiere una integración institucional autorizada en servidor; puede ingresar los datos manualmente.',
          data: null,
        };
      }

      try {
        const res = await fetch('./api/identidad/consultar', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo_documento, numero_documento, autorizacion_datos }),
          signal,
        });

        let body = null;
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          body = await res.json();
        }

        if (body && body.status) {
          return {
            status: body.status,
            configured: body.configured,
            message: body.message || body.error || 'No fue posible realizar la consulta.',
            data: body.data || null,
          };
        }

        if (res.status === 404) {
          return { status: 'not_found', message: 'Documento no encontrado.', data: null };
        }
        if (res.status === 503 || res.status === 429) {
          return {
            status: 'unavailable',
            message: 'Servicio temporalmente no disponible.',
            data: null,
          };
        }
        return { status: 'error', message: 'No fue posible realizar la consulta.', data: null };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { status: 'aborted', message: '', data: null };
        }
        return {
          status: 'error',
          message: 'No fue posible realizar la consulta.',
          data: null,
        };
      }
    },

    async createNino(payload) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest('./api/ninos', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      const valid = validateStaticNino(payload);
      const all = readJson(STORAGE_KEYS.ninos, []);

      const dupDoc = all.find((r) => r.clave_duplicado_doc === valid.clave_duplicado_doc);
      if (dupDoc) {
        throw makeHttpError(
          `Ya existe un niño registrado con el documento ${valid.tipo_documento} ${valid.numero_documento}.`,
          409
        );
      }

      const dup = all.find(
        (r) =>
          r.clave_duplicado_tel === valid.clave_duplicado_tel ||
          r.clave_duplicado_acu === valid.clave_duplicado_acu
      );
      if (dup) {
        throw makeHttpError(
          `Ya existe un registro para "${valid.nombre_nino}" con el mismo acudiente o número de contacto.`,
          409
        );
      }

      const now = new Date().toISOString();
      const record = {
        id: generateId(),
        ...valid,
        fecha_autorizacion: now,
        fecha_registro: now,
        fecha_actualizacion: now,
      };
      all.push(record);
      writeJson(STORAGE_KEYS.ninos, all);

      return {
        ok: true,
        nombre_nino: record.nombre_nino,
        message: `¡${record.nombre_nino} ha sido registrado correctamente para recibir su regalo navideño!`,
      };
    },

    async listNinos(filters = {}) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest(`./api/ninos${buildQuery(filters)}`, { method: 'GET' });
      }
      requireStaticAuth();
      const all = readJson(STORAGE_KEYS.ninos, []);
      const registros = filterStaticRows(all, filters);
      return {
        registros,
        stats: computeStats(all),
        filterOptions: computeFilterOptions(all),
        totalFiltrados: registros.length,
      };
    },

    async getStats() {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest('./api/stats', { method: 'GET' });
      }
      requireStaticAuth();
      const all = readJson(STORAGE_KEYS.ninos, []);
      return { stats: computeStats(all) };
    },

    async updateNino(id, payload) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest(`./api/ninos/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      requireStaticAuth();
      const valid = validateStaticNino(payload);
      const all = readJson(STORAGE_KEYS.ninos, []);
      const idx = all.findIndex((r) => r.id === id);
      if (idx === -1) {
        throw makeHttpError('No se encontró el registro del niño que intenta editar.', 404);
      }

      const dupDoc = all.find(
        (r) => r.id !== id && r.clave_duplicado_doc === valid.clave_duplicado_doc
      );
      if (dupDoc) {
        throw makeHttpError(
          `Otro registro ya tiene asignado el documento ${valid.tipo_documento} ${valid.numero_documento}.`,
          409
        );
      }

      const dup = all.find(
        (r) =>
          r.id !== id &&
          (r.clave_duplicado_tel === valid.clave_duplicado_tel ||
            r.clave_duplicado_acu === valid.clave_duplicado_acu)
      );
      if (dup) {
        throw makeHttpError(
          `Otro registro ya coincide con "${valid.nombre_nino}" y el mismo acudiente o número de contacto.`,
          409
        );
      }

      const updated = {
        ...all[idx],
        ...valid,
        fecha_actualizacion: new Date().toISOString(),
      };
      all[idx] = updated;
      writeJson(STORAGE_KEYS.ninos, all);

      return {
        record: updated,
        stats: computeStats(all),
        filterOptions: computeFilterOptions(all),
        message: `Los datos de ${updated.nombre_nino} fueron actualizados correctamente.`,
      };
    },

    async deleteNino(id) {
      const mode = await detectMode();
      if (mode === 'backend') {
        return backendRequest(`./api/ninos/${encodeURIComponent(id)}`, { method: 'DELETE' });
      }
      requireStaticAuth();
      const all = readJson(STORAGE_KEYS.ninos, []);
      const idx = all.findIndex((r) => r.id === id);
      if (idx === -1) {
        throw makeHttpError('No se encontró el registro del niño que intenta eliminar.', 404);
      }
      const [deleted] = all.splice(idx, 1);
      writeJson(STORAGE_KEYS.ninos, all);

      return {
        deleted,
        stats: computeStats(all),
        filterOptions: computeFilterOptions(all),
        message: `El registro de ${deleted.nombre_nino} fue eliminado correctamente.`,
      };
    },

    async exportExcel(filters = {}) {
      const mode = await detectMode();
      if (mode === 'backend') {
        window.location.href = `./api/ninos/export/excel${buildQuery(filters)}`;
        return;
      }
      exportStaticExcel(filters);
    },
  };
})();
