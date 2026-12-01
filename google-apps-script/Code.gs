/**
 * ============================================================================
 * REGISTRO NAVIDEÑO DE NIÑOS — Google Apps Script Intermediario Seguro
 * ============================================================================
 * Documento destino fijo:
 * https://docs.google.com/spreadsheets/d/1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q/edit
 *
 * INSTRUCCIONES DE SEGURIDAD:
 * 1. Abra su Google Sheet -> Extensiones -> Apps Script.
 * 2. Pegue este archivo completo en Code.gs y guarde.
 * 3. En Configuración del proyecto -> Propiedades de secuencia de comandos,
 *    cree la propiedad `API_SECRET` con una clave larga aleatoria (nunca la exponga
 *    en el frontend; úsela únicamente en el backend en `GOOGLE_APPS_SCRIPT_SECRET`).
 * 4. Implemente como Aplicación web:
 *    - Ejecutar como: Yo (propietario de la hoja).
 *    - Quién tiene acceso: Cualquier usuario (el acceso real está protegido por API_SECRET).
 * 5. Copie la URL de la aplicación web en `GOOGLE_APPS_SCRIPT_URL` de su `.env`.
 */

const SPREADSHEET_ID = '1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q';
const SHEET_NAME = 'REGISTRO_NAVIDAD';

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
];

const TIPOS_DOC_VALIDOS = ['RC', 'TI', 'NUIP', 'PPT', 'CE', 'PAS'];
const SEXOS_VALIDOS = ['Niño', 'Niña'];

/**
 * Normaliza textos (sin tildes, minúsculas, espacios colapsados) para evitar duplicados.
 */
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

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * Verifica el secreto compartido almacenado únicamente en Script Properties.
 */
function verificarAutorizacion_(body) {
  const expected = PropertiesService.getScriptProperties().getProperty('API_SECRET');
  if (!expected || expected.length < 12) {
    return {
      ok: false,
      error: 'Configuración de seguridad incompleta: defina API_SECRET en Propiedades del script.',
    };
  }
  const provided = body && typeof body.secret === 'string' ? body.secret : '';
  if (!provided || provided !== expected) {
    return { ok: false, error: 'Solicitud no autorizada.' };
  }
  return { ok: true };
}

/**
 * Obtiene la pestaña REGISTRO_NAVIDAD o la crea respetando datos existentes.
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

  // Si la hoja existe y está totalmente vacía, escribir encabezados sin borrar nada
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setBackground('#14532D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
  }

  return sheet;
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
  const tipo_documento = limpiarTexto_(raw.tipo_documento).toUpperCase();
  const numero_documento = limpiarDigitos_(raw.numero_documento);
  const nombre_nino = limpiarTexto_(raw.nombre_nino);
  const fecha_nacimiento = limpiarTexto_(raw.fecha_nacimiento);
  const edad = Number(raw.edad);
  const sexo = limpiarTexto_(raw.sexo);
  const municipio = limpiarTexto_(raw.municipio);
  const barrio_vereda = limpiarTexto_(raw.barrio_vereda);
  const nombre_acudiente = limpiarTexto_(raw.nombre_acudiente);
  const telefono = limpiarDigitos_(raw.telefono);
  const observaciones = limpiarTexto_(raw.observaciones).slice(0, 500);

  if (TIPOS_DOC_VALIDOS.indexOf(tipo_documento) === -1) {
    return { ok: false, error: 'Tipo de documento inválido.' };
  }
  if (!/^[0-9]{5,15}$/.test(numero_documento)) {
    return { ok: false, error: 'Número de documento inválido (5 a 15 dígitos).' };
  }
  if (nombre_nino.length < 2) {
    return { ok: false, error: 'Nombre completo del niño obligatorio.' };
  }
  if (!Number.isInteger(edad) || edad < 0 || edad > 12) {
    return { ok: false, error: 'La edad permitida es de 0 a 12 años.' };
  }
  if (SEXOS_VALIDOS.indexOf(sexo) === -1) {
    return { ok: false, error: 'Sexo debe ser Niño o Niña.' };
  }
  if (municipio.length < 2 || barrio_vereda.length < 2) {
    return { ok: false, error: 'Municipio y barrio/corregimiento/vereda son obligatorios.' };
  }
  if (nombre_acudiente.length < 2) {
    return { ok: false, error: 'Nombre del acudiente obligatorio.' };
  }
  if (!/^[0-9]{7,15}$/.test(telefono)) {
    return { ok: false, error: 'Teléfono inválido (7 a 15 dígitos).' };
  }
  if (raw.autorizacion_datos !== true) {
    return { ok: false, error: 'Se requiere autorización del representante legal (Ley 1581 de 2012).' };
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
  let de6a11 = 0;
  let de12 = 0;
  for (let i = 0; i < registros.length; i++) {
    const e = registros[i].edad;
    if (e >= 0 && e <= 5) de0a5++;
    else if (e >= 6 && e <= 11) de6a11++;
    else if (e === 12) de12++;
  }
  return { total: registros.length, de0a5: de0a5, de6a11: de6a11, de12: de12 };
}

/**
 * Endpoint HTTP POST principal con LockService para evitar conflictos simultáneos.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, status: 400, error: 'Cuerpo de solicitud vacío.' });
    }

    const body = JSON.parse(e.postData.contents);
    const auth = verificarAutorizacion_(body);
    if (!auth.ok) {
      return jsonResponse_({ ok: false, status: 401, error: auth.error });
    }

    lock.waitLock(15000);
    const sheet = obtenerHojaRegistro_();
    const action = String(body.action || 'create').toLowerCase();

    if (action === 'list') {
      const registros = leerRegistros_(sheet);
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

    if (action === 'create') {
      const val = validarRegistro_(body.data || {});
      if (!val.ok) {
        return jsonResponse_({ ok: false, status: 400, error: val.error });
      }

      const registros = leerRegistros_(sheet);
      const dupMsg = buscarDuplicado_(registros, val.data, null);
      if (dupMsg) {
        return jsonResponse_({ ok: false, status: 409, error: dupMsg });
      }

      const id = Utilities.getUuid();
      const fechaRegistro = new Date().toISOString();
      const d = val.data;

      // Prefijo ' en campos numéricos de texto para conservar formato exacto sin notación científica
      sheet.appendRow([
        id,
        fechaRegistro,
        d.tipo_documento,
        "'" + d.numero_documento,
        d.nombre_nino,
        d.fecha_nacimiento ? "'" + d.fecha_nacimiento : '',
        d.edad,
        d.sexo,
        d.municipio,
        d.barrio_vereda,
        d.nombre_acudiente,
        "'" + d.telefono,
        d.observaciones,
      ]);

      const record = Object.assign({ id: id, fecha_registro: fechaRegistro }, d);
      return jsonResponse_({
        ok: true,
        status: 201,
        record: record,
        message: '¡' + d.nombre_nino + ' ha sido registrado correctamente para recibir su regalo navideño!',
      });
    }

    if (action === 'update') {
      const id = String(body.id || '').trim();
      if (!id) {
        return jsonResponse_({ ok: false, status: 400, error: 'ID de registro requerido.' });
      }

      const val = validarRegistro_(body.data || {});
      if (!val.ok) {
        return jsonResponse_({ ok: false, status: 400, error: val.error });
      }

      const registros = leerRegistros_(sheet);
      let existing = null;
      for (let i = 0; i < registros.length; i++) {
        if (registros[i].id === id) {
          existing = registros[i];
          break;
        }
      }
      if (!existing) {
        return jsonResponse_({ ok: false, status: 404, error: 'Registro no encontrado.' });
      }

      const dupMsg = buscarDuplicado_(registros, val.data, id);
      if (dupMsg) {
        return jsonResponse_({ ok: false, status: 409, error: dupMsg });
      }

      const d = val.data;
      sheet.getRange(existing.rowNumber, 1, 1, HEADERS.length).setValues([
        [
          existing.id,
          existing.fecha_registro,
          d.tipo_documento,
          "'" + d.numero_documento,
          d.nombre_nino,
          d.fecha_nacimiento ? "'" + d.fecha_nacimiento : '',
          d.edad,
          d.sexo,
          d.municipio,
          d.barrio_vereda,
          d.nombre_acudiente,
          "'" + d.telefono,
          d.observaciones,
        ],
      ]);

      const updated = Object.assign({ id: existing.id, fecha_registro: existing.fecha_registro }, d);
      return jsonResponse_({
        ok: true,
        status: 200,
        record: updated,
        message: 'Los datos de ' + d.nombre_nino + ' fueron actualizados correctamente.',
      });
    }

    if (action === 'delete') {
      const id = String(body.id || '').trim();
      if (!id) {
        return jsonResponse_({ ok: false, status: 400, error: 'ID de registro requerido.' });
      }

      const registros = leerRegistros_(sheet);
      let existing = null;
      for (let i = 0; i < registros.length; i++) {
        if (registros[i].id === id) {
          existing = registros[i];
          break;
        }
      }
      if (!existing) {
        return jsonResponse_({ ok: false, status: 404, error: 'Registro no encontrado.' });
      }

      sheet.deleteRow(existing.rowNumber);
      return jsonResponse_({
        ok: true,
        status: 200,
        deleted: existing,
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
    error: 'Acceso restringido. Utilice únicamente solicitudes POST autorizadas desde el backend.',
  });
}
