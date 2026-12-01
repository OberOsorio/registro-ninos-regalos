/**
 * ============================================================================
 * REGISTRO NAVIDEÑO DE NIÑOS — Google Apps Script Seguro (16 Columnas)
 * ============================================================================
 * Documento destino fijo:
 * https://docs.google.com/spreadsheets/d/1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q/edit
 *
 * MODOS SOPORTADOS (ambos mantienen tu Google Sheet 100% PRIVADO):
 *
 * A) CONEXIÓN DIRECTA DESDE GITHUB PAGES (sin servidor externo, 100% gratis):
 *    1. Abre tu Google Sheet -> Extensiones -> Apps Script.
 *    2. Pega este archivo completo en Code.gs y guarda.
 *    3. Ve a Configuración del proyecto (ícono de engranaje) ->
 *       Propiedades de secuencia de comandos -> Agregar propiedad:
 *         - ADMIN_USER     = tu usuario administrador (ej. coordinador)
 *         - ADMIN_PASSWORD = tu contraseña privada robusta (mín. 8 caracteres)
 *         (SESSION_SECRET se genera automáticamente si no lo defines).
 *    4. Clic en Implementar -> Nueva implementación -> Aplicación web:
 *         - Ejecutar como: Yo (propietario de la hoja)
 *         - Quién tiene acceso: Cualquier usuario
 *    5. Copia la URL terminada en /exec y pégala en APPS_SCRIPT_URL
 *       dentro de docs/js/config.js.
 *
 * B) PUENTE PARA BACKEND NODE.JS (Render / Railway / Docker):
 *    - Agrega también la propiedad API_SECRET (mín. 12 caracteres) y úsala en
 *      GOOGLE_APPS_SCRIPT_SECRET junto a GOOGLE_APPS_SCRIPT_URL en el backend.
 */

const SPREADSHEET_ID = '1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q';
const SHEET_NAME = 'REGISTRO_NAVIDAD';
const BARRIOS_SHEET_NAME = 'BARRIOS_CONFIG';

const HEADERS = [
  'ID_REGISTRO',
  'FECHA_REGISTRO',
  'TIPO_DOCUMENTO',
  'NUMERO_DOCUMENTO',
  'NOMBRE_COMPLETO',
  'FECHA_NACIMIENTO',
  'EDAD',
  'SEXO',
  'MUNICIPIO',
  'BARRIO_CORREGIMIENTO_VEREDA',
  'NOMBRE_ACUDIENTE',
  'TELEFONO',
  'OBSERVACIONES',
  'ESTADO_ENTREGA',
  'FECHA_ENTREGA',
  'RESPONSABLE_ENTREGA',
];

const BARRIOS_HEADERS = ['ID', 'DEPARTAMENTO', 'MUNICIPIO', 'NOMBRE'];

const TIPOS_DOC_VALIDOS = ['RC', 'TI', 'NUIP', 'PPT', 'CE', 'PAS'];
const SEXOS_VALIDOS = ['Niño', 'Niña'];
const ESTADOS_ENTREGA_VALIDOS = ['Pendiente', 'Entregado'];
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const WEAK_PASSWORDS = ['admin', 'admin123', '123456', '12345678', 'password', 'navidad2025', 'navidad2026!'];

function normalizar_(valor) {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function limpiarTexto_(valor) {
  return String(valor || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function limpiarDigitos_(valor) {
  return String(valor || '').replace(/\D+/g, '');
}

function normalizarEstadoEntrega_(valor) {
  return normalizar_(valor) === 'entregado' ? 'Entregado' : 'Pendiente';
}

function timingSafeEqual_(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (s1.length !== s2.length || s1.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function toBase64Url_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function getSessionSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('SESSION_SECRET');
  if (!secret || secret.length < 24) {
    secret =
      Utilities.getUuid().replace(/-/g, '') +
      Utilities.getUuid().replace(/-/g, '');
    props.setProperty('SESSION_SECRET', secret);
  }
  return secret;
}

function signSessionToken_(usuario) {
  const payload = JSON.stringify({
    u: usuario,
    exp: Date.now() + SESSION_TTL_MS,
  });
  const payloadB64 = toBase64Url_(Utilities.newBlob(payload).getBytes());
  const sigBytes = Utilities.computeHmacSha256Signature(payloadB64, getSessionSecret_());
  const sigB64 = toBase64Url_(sigBytes);
  return payloadB64 + '.' + sigB64;
}

function verifySessionToken_(token) {
  if (!token || typeof token !== 'string') return { ok: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { ok: false };

  const payloadB64 = parts[0];
  const sigB64 = parts[1];
  const expectedBytes = Utilities.computeHmacSha256Signature(payloadB64, getSessionSecret_());
  const expectedB64 = toBase64Url_(expectedBytes);
  if (!timingSafeEqual_(sigB64, expectedB64)) return { ok: false };

  try {
    const padded = payloadB64 + '==='.slice((payloadB64.length + 3) % 4);
    const jsonStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString('UTF-8');
    const data = JSON.parse(jsonStr);
    if (!data || !data.u || !data.exp || Number(data.exp) < Date.now()) {
      return { ok: false };
    }
    return { ok: true, user: String(data.u) };
  } catch (_) {
    return { ok: false };
  }
}

function verificarAutorizacionAdmin_(body) {
  const props = PropertiesService.getScriptProperties();

  // 1) Autorización mediante API_SECRET (cuando llama un backend Node.js)
  const expectedApiSecret = props.getProperty('API_SECRET');
  if (
    expectedApiSecret &&
    expectedApiSecret.length >= 12 &&
    body &&
    typeof body.secret === 'string' &&
    timingSafeEqual_(body.secret, expectedApiSecret)
  ) {
    return { ok: true, user: 'backend' };
  }

  // 2) Autorización mediante token HMAC firmado por este Apps Script (panel admin en GitHub Pages)
  const tokenCheck = verifySessionToken_(body && body.sessionToken);
  if (tokenCheck.ok) {
    return { ok: true, user: tokenCheck.user };
  }

  return { ok: false, error: 'Acceso restringido. Inicie sesión con sus credenciales administrativas.' };
}

function verificarCredencialesLogin_(usuarioInput, claveInput) {
  const cache = CacheService.getScriptCache();
  const lockKey = 'rnav_login_fails';
  const fails = Number(cache.get(lockKey) || '0');
  if (fails >= 10) {
    return {
      ok: false,
      status: 429,
      error: 'Demasiados intentos fallidos. Espere 15 minutos e intente nuevamente.',
    };
  }

  const props = PropertiesService.getScriptProperties();
  const expectedUser = limpiarTexto_(props.getProperty('ADMIN_USER') || '');
  const expectedPass = String(props.getProperty('ADMIN_PASSWORD') || '').trim();

  if (!expectedUser || !expectedPass || expectedPass.length < 8) {
    return {
      ok: false,
      status: 503,
      error:
        'Configure ADMIN_USER y ADMIN_PASSWORD (mín. 8 caracteres) en Propiedades del proyecto de Google Apps Script.',
    };
  }
  if (WEAK_PASSWORDS.indexOf(expectedPass.toLowerCase()) !== -1) {
    return {
      ok: false,
      status: 503,
      error:
        'Por seguridad, cambie ADMIN_PASSWORD en Google Apps Script por una contraseña privada robusta.',
    };
  }

  const uOk = timingSafeEqual_(limpiarTexto_(usuarioInput).toLowerCase(), expectedUser.toLowerCase());
  const pOk = timingSafeEqual_(String(claveInput || ''), expectedPass);

  if (!uOk || !pOk) {
    cache.put(lockKey, String(fails + 1), 900);
    return {
      ok: false,
      status: 401,
      error: 'Usuario o contraseña incorrectos.',
    };
  }

  cache.remove(lockKey);
  return {
    ok: true,
    status: 200,
    user: expectedUser,
    sessionToken: signSessionToken_(expectedUser),
  };
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * Obtiene la pestaña REGISTRO_NAVIDAD o la crea/actualiza respetando todos los datos existentes.
 */
function obtenerHojaRegistro_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setBackground('#14532D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
    return sheet;
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setBackground('#14532D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
    return sheet;
  }

  // Si la hoja tiene las 13 columnas anteriores, agrega las 3 columnas de entrega al final sin borrar datos
  const currentHeaders = sheet.getRange(1, 1, 1, HEADERS.length).getDisplayValues()[0];
  if (!currentHeaders[13] || !currentHeaders[14] || !currentHeaders[15]) {
    sheet.getRange(1, 14, 1, 3)
      .setValues([HEADERS.slice(13)])
      .setBackground('#14532D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
  }

  return sheet;
}

function obtenerHojaBarrios_(crearSiNoExiste) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(BARRIOS_SHEET_NAME);
  if (!sheet) {
    if (!crearSiNoExiste) return null;
    sheet = ss.insertSheet(BARRIOS_SHEET_NAME);
    sheet.appendRow(BARRIOS_HEADERS);
    sheet.getRange(1, 1, 1, BARRIOS_HEADERS.length)
      .setBackground('#14532D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0 && crearSiNoExiste) {
    sheet.appendRow(BARRIOS_HEADERS);
  }
  return sheet;
}

function leerBarrios_(departamento, municipio) {
  const sheet = obtenerHojaBarrios_(false);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, BARRIOS_HEADERS.length).getDisplayValues();
  const depFilter = normalizar_(departamento);
  const munFilter = normalizar_(municipio);
  const barrios = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const id = String(row[0] || '').trim();
    const dep = String(row[1] || '').trim();
    const mun = String(row[2] || '').trim();
    const nombre = String(row[3] || '').trim();
    if (!nombre) continue;

    if (depFilter && dep && normalizar_(dep) !== depFilter) continue;
    if (munFilter && mun && normalizar_(mun) !== munFilter) continue;

    barrios.push({
      rowNumber: i + 2,
      id: id || 'b-' + (i + 2),
      departamento: dep,
      municipio: mun,
      nombre: nombre,
    });
  }

  barrios.sort(function (a, b) {
    return a.nombre.localeCompare(b.nombre, 'es');
  });
  return barrios;
}

function filaAObjeto_(row, rowNumber) {
  return {
    rowNumber: rowNumber,
    id: String(row[0] || '').trim(),
    fecha_registro: String(row[1] || '').trim(),
    tipo_documento: String(row[2] || '').trim(),
    numero_documento: limpiarDigitos_(row[3]),
    nombre_nino: String(row[4] || '').trim(),
    fecha_nacimiento: String(row[5] || '').trim(),
    edad: Number(row[6] === '' ? 0 : row[6]),
    sexo: String(row[7] || '').trim(),
    municipio: String(row[8] || '').trim(),
    barrio_vereda: String(row[9] || '').trim(),
    nombre_acudiente: String(row[10] || '').trim(),
    telefono: limpiarDigitos_(row[11]),
    observaciones: String(row[12] || '').trim(),
    estado_entrega: normalizarEstadoEntrega_(row[13]),
    fecha_entrega: String(row[14] || '').trim(),
    responsable_entrega: String(row[15] || '').trim(),
  };
}

function leerRegistros_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
  const registros = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (!row[0] && !row[4]) continue;
    registros.push(filaAObjeto_(row, i + 2));
  }
  return registros;
}

function validarRegistro_(raw) {
  const errors = {};
  const tipo_documento = limpiarTexto_(raw.tipo_documento).toUpperCase();
  const numero_documento = limpiarDigitos_(raw.numero_documento);
  const nombre_nino = limpiarTexto_(raw.nombre_nino);
  const fecha_nacimiento = limpiarTexto_(raw.fecha_nacimiento);
  const edad = raw.edad === '' || raw.edad === null || raw.edad === undefined ? NaN : Number(raw.edad);
  const sexo = limpiarTexto_(raw.sexo);
  const municipio = limpiarTexto_(raw.municipio);
  const barrio_vereda = limpiarTexto_(raw.barrio_vereda);
  const nombre_acudiente = limpiarTexto_(raw.nombre_acudiente);
  const telefono = limpiarDigitos_(raw.telefono);
  const observaciones = limpiarTexto_(raw.observaciones).slice(0, 500);

  if (TIPOS_DOC_VALIDOS.indexOf(tipo_documento) === -1) {
    errors.tipo_documento = 'Seleccione un tipo de documento válido.';
  }
  if (!/^[0-9]{5,15}$/.test(numero_documento)) {
    errors.numero_documento = 'Ingrese un número de documento numérico válido (5 a 15 dígitos).';
  }
  if (nombre_nino.length < 2) {
    errors.nombre_nino = 'Ingrese el nombre completo del niño.';
  }
  if (!Number.isInteger(edad) || edad < 0 || edad > 12) {
    errors.edad = 'La edad permitida para el registro es de 0 a 12 años.';
  }
  if (SEXOS_VALIDOS.indexOf(sexo) === -1) {
    errors.sexo = 'Seleccione si es Niño o Niña.';
  }
  if (municipio.length < 2) {
    errors.municipio = 'Seleccione un municipio válido.';
  }
  if (barrio_vereda.length < 2) {
    errors.barrio_vereda = 'Ingrese o seleccione el barrio, corregimiento o vereda.';
  }
  if (nombre_acudiente.length < 2) {
    errors.nombre_acudiente = 'Ingrese el nombre del padre, madre o acudiente.';
  }
  if (!/^[0-9]{7,15}$/.test(telefono)) {
    errors.telefono = 'Ingrese un número de contacto numérico válido (7 a 15 dígitos).';
  }

  const errorKeys = Object.keys(errors);
  if (errorKeys.length > 0) {
    return { ok: false, error: errors[errorKeys[0]], errors: errors };
  }

  return {
    ok: true,
    data: {
      tipo_documento: tipo_documento,
      numero_documento: numero_documento,
      nombre_nino: nombre_nino,
      fecha_nacimiento: fecha_nacimiento,
      edad: edad,
      sexo: sexo,
      municipio: municipio,
      barrio_vereda: barrio_vereda,
      nombre_acudiente: nombre_acudiente,
      telefono: telefono,
      observaciones: observaciones,
    },
  };
}

function buscarDuplicado_(registros, data, excludeId) {
  const targetDoc = data.tipo_documento + '|' + data.numero_documento;
  const targetTel = normalizar_(data.nombre_nino) + '|' + data.telefono;
  const targetAcu = normalizar_(data.nombre_nino) + '|' + normalizar_(data.nombre_acudiente);

  for (let i = 0; i < registros.length; i++) {
    const r = registros[i];
    if (excludeId && r.id === excludeId) continue;

    if (r.tipo_documento + '|' + r.numero_documento === targetDoc) {
      return (
        'Ya existe un niño registrado con el documento ' +
        data.tipo_documento +
        ' ' +
        data.numero_documento +
        '.'
      );
    }
    if (
      normalizar_(r.nombre_nino) + '|' + r.telefono === targetTel ||
      normalizar_(r.nombre_nino) + '|' + normalizar_(r.nombre_acudiente) === targetAcu
    ) {
      return (
        'Ya existe un registro para "' +
        data.nombre_nino +
        '" con el mismo acudiente o número de contacto.'
      );
    }
  }
  return null;
}

function calcularEstadisticas_(registros) {
  let de0a5 = 0;
  let de6a12 = 0;
  let pendientes = 0;
  let entregados = 0;
  for (let i = 0; i < registros.length; i++) {
    const e = registros[i].edad;
    if (e >= 0 && e <= 5) de0a5++;
    else if (e >= 6 && e <= 12) de6a12++;

    if (normalizarEstadoEntrega_(registros[i].estado_entrega) === 'Entregado') {
      entregados++;
    } else {
      pendientes++;
    }
  }
  const total = registros.length;
  return {
    total: total,
    de0a5: de0a5,
    de6a12: de6a12,
    pendientes: pendientes,
    entregados: entregados,
    porcentajeEntregados: total > 0 ? Math.round((entregados / total) * 100) : 0,
  };
}

function construirFila_(r) {
  return [
    r.id,
    r.fecha_registro,
    r.tipo_documento,
    "'" + r.numero_documento,
    r.nombre_nino,
    r.fecha_nacimiento ? "'" + r.fecha_nacimiento : '',
    r.edad,
    r.sexo,
    r.municipio,
    r.barrio_vereda,
    r.nombre_acudiente,
    "'" + r.telefono,
    r.observaciones || '',
    normalizarEstadoEntrega_(r.estado_entrega),
    r.fecha_entrega ? "'" + r.fecha_entrega : '',
    r.responsable_entrega || '',
  ];
}

function limpiarFilaInterna_(r) {
  return {
    id: r.id,
    fecha_registro: r.fecha_registro,
    fecha_actualizacion: r.fecha_registro,
    tipo_documento: r.tipo_documento,
    numero_documento: r.numero_documento,
    nombre_nino: r.nombre_nino,
    fecha_nacimiento: r.fecha_nacimiento,
    edad: r.edad,
    sexo: r.sexo,
    municipio: r.municipio,
    barrio_vereda: r.barrio_vereda,
    nombre_acudiente: r.nombre_acudiente,
    telefono: r.telefono,
    observaciones: r.observaciones,
    estado_entrega: r.estado_entrega,
    fecha_entrega: r.fecha_entrega,
    responsable_entrega: r.responsable_entrega,
  };
}

/**
 * Endpoint HTTP POST principal con LockService para evitar conflictos simultáneos.
 * Soporta tanto llamadas desde el backend Node.js (API_SECRET) como conexión
 * directa y segura desde GitHub Pages (registro público + sesiones HMAC).
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, status: 400, error: 'Cuerpo de solicitud vacío.' });
    }

    const body = JSON.parse(e.postData.contents);
    const action = String(body.action || 'public_create').toLowerCase();

    // ------------------------------------------------------------------------
    // Acciones públicas seguras (no exponen datos de niños ni estadísticas)
    // ------------------------------------------------------------------------
    if (action === 'health') {
      return jsonResponse_({
        ok: true,
        status: 200,
        database: 'google-sheets',
        table: SHEET_NAME,
        columns: HEADERS.length,
      });
    }

    if (action === 'login') {
      const loginRes = verificarCredencialesLogin_(body.usuario, body.clave);
      if (!loginRes.ok) {
        return jsonResponse_(loginRes);
      }
      return jsonResponse_({
        ok: true,
        status: 200,
        authenticated: true,
        user: loginRes.user,
        sessionToken: loginRes.sessionToken,
        dbProvider: 'Google Sheets (' + SHEET_NAME + ')',
      });
    }

    if (action === 'session') {
      const check = verifySessionToken_(body.sessionToken);
      return jsonResponse_({
        ok: true,
        status: 200,
        authenticated: check.ok,
        user: check.ok ? check.user : null,
        dbProvider: 'Google Sheets (' + SHEET_NAME + ')',
      });
    }

    if (action === 'logout') {
      return jsonResponse_({ ok: true, status: 200 });
    }

    if (action === 'barrios_list') {
      const barrios = leerBarrios_(body.departamento, body.municipio).map(function (b) {
        return {
          id: b.id,
          departamento: b.departamento,
          municipio: b.municipio,
          nombre: b.nombre,
        };
      });
      return jsonResponse_({ ok: true, status: 200, barrios: barrios });
    }

    if (action === 'public_create') {
      const val = validarRegistro_(body.data || {});
      if (!val.ok) {
        return jsonResponse_({ ok: false, status: 400, error: val.error, errors: val.errors });
      }

      lock.waitLock(15000);
      const sheet = obtenerHojaRegistro_();
      const registros = leerRegistros_(sheet);
      const dupMsg = buscarDuplicado_(registros, val.data, null);
      if (dupMsg) {
        return jsonResponse_({ ok: false, status: 409, error: dupMsg });
      }

      const record = Object.assign(
        {
          id: Utilities.getUuid(),
          fecha_registro: new Date().toISOString(),
          estado_entrega: 'Pendiente',
          fecha_entrega: '',
          responsable_entrega: '',
        },
        val.data
      );

      sheet.appendRow(construirFila_(record));
      return jsonResponse_({
        ok: true,
        status: 201,
        message: '¡' + record.nombre_nino + ' ha sido registrado correctamente para recibir su regalo navideño!',
      });
    }

    if (action === 'public_lookup') {
      const numDoc = limpiarDigitos_(body.numero_documento);
      if (!/^[0-9]{5,15}$/.test(numDoc)) {
        return jsonResponse_({ ok: true, status: 200, found: false });
      }
      const sheet = obtenerHojaRegistro_();
      const registros = leerRegistros_(sheet);
      for (let i = 0; i < registros.length; i++) {
        if (limpiarDigitos_(registros[i].numero_documento) === numDoc) {
          const r = registros[i];
          return jsonResponse_({
            ok: true,
            status: 200,
            found: true,
            record: {
              id: r.id,
              tipo_documento: r.tipo_documento,
              numero_documento: r.numero_documento,
              nombre_nino: r.nombre_nino,
              fecha_nacimiento: r.fecha_nacimiento,
              edad: r.edad,
              sexo: r.sexo,
              municipio: r.municipio,
              barrio_vereda: r.barrio_vereda,
              nombre_acudiente: r.nombre_acudiente,
              telefono: r.telefono,
              observaciones: r.observaciones,
            },
          });
        }
      }
      return jsonResponse_({ ok: true, status: 200, found: false });
    }

    if (action === 'public_update') {
      const id = String(body.id || '').trim();
      if (!id) {
        return jsonResponse_({ ok: false, status: 400, error: 'ID de registro requerido.' });
      }

      const val = validarRegistro_(body.data || {});
      if (!val.ok) {
        return jsonResponse_({ ok: false, status: 400, error: val.error, errors: val.errors });
      }

      lock.waitLock(15000);
      const sheet = obtenerHojaRegistro_();
      const registros = leerRegistros_(sheet);
      let existingIdx = -1;
      for (let i = 0; i < registros.length; i++) {
        if (registros[i].id === id) {
          existingIdx = i;
          break;
        }
      }
      if (existingIdx === -1) {
        return jsonResponse_({ ok: false, status: 404, error: 'Registro no encontrado.' });
      }
      const existing = registros[existingIdx];

      // Regla de integridad: desde el formulario público no se puede eliminar información ya guardada (solo el administrador puede hacerlo)
      if (
        (existing.fecha_nacimiento && !val.data.fecha_nacimiento) ||
        (existing.observaciones && !val.data.observaciones)
      ) {
        return jsonResponse_({
          ok: false,
          status: 403,
          error:
            'No está permitido eliminar información ya registrada. Solo el administrador puede eliminar datos o registros.',
        });
      }

      const dupMsg = buscarDuplicado_(registros, val.data, id);
      if (dupMsg) {
        return jsonResponse_({ ok: false, status: 409, error: dupMsg });
      }

      const updated = Object.assign(
        {
          id: existing.id,
          fecha_registro: existing.fecha_registro,
          estado_entrega: existing.estado_entrega,
          fecha_entrega: existing.fecha_entrega,
          responsable_entrega: existing.responsable_entrega,
        },
        val.data
      );

      sheet.getRange(existing.rowNumber, 1, 1, HEADERS.length).setValues([construirFila_(updated)]);
      return jsonResponse_({
        ok: true,
        status: 200,
        nombre_nino: updated.nombre_nino,
        message: 'Los datos de ' + updated.nombre_nino + ' fueron actualizados correctamente.',
      });
    }

    // ------------------------------------------------------------------------
    // Acciones administrativas protegidas (requieren sesión HMAC o API_SECRET)
    // ------------------------------------------------------------------------
    const auth = verificarAutorizacionAdmin_(body);
    if (!auth.ok) {
      return jsonResponse_({ ok: false, status: 401, error: auth.error });
    }

    lock.waitLock(15000);

    if (action === 'barrios_add') {
      const dep = limpiarTexto_(body.departamento);
      const mun = limpiarTexto_(body.municipio);
      const nombre = limpiarTexto_(body.nombre);
      if (nombre.length < 2) {
        return jsonResponse_({ ok: false, status: 400, error: 'Ingrese el nombre del barrio, corregimiento o vereda.' });
      }
      const existing = leerBarrios_(dep, mun);
      for (let i = 0; i < existing.length; i++) {
        if (
          normalizar_(existing[i].departamento) === normalizar_(dep) &&
          normalizar_(existing[i].municipio) === normalizar_(mun) &&
          normalizar_(existing[i].nombre) === normalizar_(nombre)
        ) {
          return jsonResponse_({ ok: false, status: 409, error: 'Esa ubicación ya existe en la lista.' });
        }
      }
      const bSheet = obtenerHojaBarrios_(true);
      const item = {
        id: Utilities.getUuid(),
        departamento: dep,
        municipio: mun,
        nombre: nombre,
      };
      bSheet.appendRow([item.id, item.departamento, item.municipio, item.nombre]);
      return jsonResponse_({ ok: true, status: 201, barrio: item });
    }

    if (action === 'barrios_delete') {
      const barrioId = String(body.id || '').trim();
      const bSheet = obtenerHojaBarrios_(false);
      if (!bSheet || !barrioId) {
        return jsonResponse_({ ok: false, status: 404, error: 'Ubicación no encontrada.' });
      }
      const existing = leerBarrios_('', '');
      for (let i = 0; i < existing.length; i++) {
        if (existing[i].id === barrioId) {
          bSheet.deleteRow(existing[i].rowNumber);
          return jsonResponse_({ ok: true, status: 200 });
        }
      }
      return jsonResponse_({ ok: false, status: 404, error: 'Ubicación no encontrada.' });
    }

    const sheet = obtenerHojaRegistro_();

    if (action === 'list') {
      const registros = leerRegistros_(sheet).map(limpiarFilaInterna_);
      return jsonResponse_({
        ok: true,
        status: 200,
        registros: registros,
        stats: calcularEstadisticas_(registros),
      });
    }

    if (action === 'stats') {
      const registros = leerRegistros_(sheet);
      return jsonResponse_({
        ok: true,
        status: 200,
        stats: calcularEstadisticas_(registros),
      });
    }

    if (action === 'get') {
      const id = String(body.id || '').trim();
      const registros = leerRegistros_(sheet);
      for (let i = 0; i < registros.length; i++) {
        if (registros[i].id === id) {
          return jsonResponse_({ ok: true, status: 200, record: limpiarFilaInterna_(registros[i]) });
        }
      }
      return jsonResponse_({ ok: false, status: 404, error: 'Registro no encontrado.' });
    }

    if (action === 'create') {
      const val = validarRegistro_(body.data || {});
      if (!val.ok) {
        return jsonResponse_({ ok: false, status: 400, error: val.error, errors: val.errors });
      }

      const registros = leerRegistros_(sheet);
      const dupMsg = buscarDuplicado_(registros, val.data, null);
      if (dupMsg) {
        return jsonResponse_({ ok: false, status: 409, error: dupMsg });
      }

      const record = Object.assign(
        {
          id: Utilities.getUuid(),
          fecha_registro: new Date().toISOString(),
          estado_entrega: 'Pendiente',
          fecha_entrega: '',
          responsable_entrega: '',
        },
        val.data
      );

      sheet.appendRow(construirFila_(record));
      registros.push(record);
      return jsonResponse_({
        ok: true,
        status: 201,
        record: limpiarFilaInterna_(record),
        stats: calcularEstadisticas_(registros),
        message: '¡' + record.nombre_nino + ' ha sido registrado correctamente para recibir su regalo navideño!',
      });
    }

    if (action === 'update') {
      const id = String(body.id || '').trim();
      if (!id) {
        return jsonResponse_({ ok: false, status: 400, error: 'ID de registro requerido.' });
      }

      const val = validarRegistro_(body.data || {});
      if (!val.ok) {
        return jsonResponse_({ ok: false, status: 400, error: val.error, errors: val.errors });
      }

      const registros = leerRegistros_(sheet);
      let existingIdx = -1;
      for (let i = 0; i < registros.length; i++) {
        if (registros[i].id === id) {
          existingIdx = i;
          break;
        }
      }
      if (existingIdx === -1) {
        return jsonResponse_({ ok: false, status: 404, error: 'Registro no encontrado.' });
      }
      const existing = registros[existingIdx];

      const dupMsg = buscarDuplicado_(registros, val.data, id);
      if (dupMsg) {
        return jsonResponse_({ ok: false, status: 409, error: dupMsg });
      }

      const updated = Object.assign(
        {
          id: existing.id,
          fecha_registro: existing.fecha_registro,
          estado_entrega: existing.estado_entrega,
          fecha_entrega: existing.fecha_entrega,
          responsable_entrega: existing.responsable_entrega,
        },
        val.data
      );

      sheet.getRange(existing.rowNumber, 1, 1, HEADERS.length).setValues([construirFila_(updated)]);
      registros[existingIdx] = updated;
      return jsonResponse_({
        ok: true,
        status: 200,
        record: limpiarFilaInterna_(updated),
        stats: calcularEstadisticas_(registros),
        message: 'Los datos de ' + updated.nombre_nino + ' fueron actualizados correctamente.',
      });
    }

    if (action === 'deliver') {
      const id = String(body.id || '').trim();
      const estado = limpiarTexto_(body.estado_entrega);
      const responsable = limpiarTexto_(body.responsable_entrega || (auth.user !== 'backend' ? auth.user : '')).slice(0, 120);
      const confirmarCambio = body.confirmar_cambio === true;

      if (!id) {
        return jsonResponse_({ ok: false, status: 400, error: 'ID de registro requerido.' });
      }
      if (ESTADOS_ENTREGA_VALIDOS.indexOf(estado) === -1) {
        return jsonResponse_({ ok: false, status: 400, error: 'Estado de entrega inválido.' });
      }
      if (estado === 'Entregado' && responsable.length < 2) {
        return jsonResponse_({ ok: false, status: 400, error: 'Responsable de entrega obligatorio.' });
      }

      const registros = leerRegistros_(sheet);
      let existingIdx = -1;
      for (let i = 0; i < registros.length; i++) {
        if (registros[i].id === id) {
          existingIdx = i;
          break;
        }
      }
      if (existingIdx === -1) {
        return jsonResponse_({ ok: false, status: 404, error: 'Registro no encontrado.' });
      }
      const existing = registros[existingIdx];

      if (existing.estado_entrega === 'Entregado' && !confirmarCambio) {
        return jsonResponse_({
          ok: false,
          status: 409,
          code: 'ALREADY_DELIVERED',
          error:
            'El regalo de ' +
            existing.nombre_nino +
            ' ya fue marcado como entregado. Confirme si desea modificar o revertir la entrega.',
          existingEntrega: {
            estado_entrega: existing.estado_entrega,
            fecha_entrega: existing.fecha_entrega,
            responsable_entrega: existing.responsable_entrega,
          },
        });
      }

      const updated = Object.assign({}, existing, {
        estado_entrega: estado,
        fecha_entrega: estado === 'Entregado' ? new Date().toISOString() : '',
        responsable_entrega: estado === 'Entregado' ? responsable : '',
      });

      sheet.getRange(existing.rowNumber, 1, 1, HEADERS.length).setValues([construirFila_(updated)]);
      registros[existingIdx] = updated;
      return jsonResponse_({
        ok: true,
        status: 200,
        record: limpiarFilaInterna_(updated),
        stats: calcularEstadisticas_(registros),
        message:
          estado === 'Entregado'
            ? '🎁 Entrega registrada para ' + updated.nombre_nino + '.'
            : 'El regalo de ' + updated.nombre_nino + ' quedó nuevamente como Pendiente.',
      });
    }

    if (action === 'delete') {
      const id = String(body.id || '').trim();
      if (!id) {
        return jsonResponse_({ ok: false, status: 400, error: 'ID de registro requerido.' });
      }

      const registros = leerRegistros_(sheet);
      let existingIdx = -1;
      for (let i = 0; i < registros.length; i++) {
        if (registros[i].id === id) {
          existingIdx = i;
          break;
        }
      }
      if (existingIdx === -1) {
        return jsonResponse_({ ok: false, status: 404, error: 'Registro no encontrado.' });
      }
      const existing = registros[existingIdx];

      sheet.deleteRow(existing.rowNumber);
      registros.splice(existingIdx, 1);
      return jsonResponse_({
        ok: true,
        status: 200,
        deleted: limpiarFilaInterna_(existing),
        stats: calcularEstadisticas_(registros),
        message: 'El registro de ' + existing.nombre_nino + ' fue eliminado correctamente.',
      });
    }

    return jsonResponse_({ ok: false, status: 400, error: 'Acción no reconocida.' });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      status: 500,
      error: 'Error en Google Apps Script: ' + (err && err.message ? err.message : String(err)),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}

/**
 * Bloquea consultas GET anónimas directas sobre la URL del Apps Script.
 */
function doGet() {
  return jsonResponse_({
    ok: false,
    status: 405,
    error: 'Acceso restringido. Utilice únicamente solicitudes POST autorizadas.',
  });
}
