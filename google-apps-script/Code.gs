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
 * 5. Copie la URL de la aplicación web en `GOOGLE_APPS_SCRIPT_URL` de su backend Node.js.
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
  'ESTADO_ENTREGA',
  'FECHA_ENTREGA',
  'RESPONSABLE_ENTREGA',
];

const TIPOS_DOC_VALIDOS = ['RC', 'TI', 'NUIP', 'PPT', 'CE', 'PAS'];
const SEXOS_VALIDOS = ['Niño', 'Niña'];
const ESTADOS_ENTREGA_VALIDOS = ['Pendiente', 'Entregado'];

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

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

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
    sheet.getRange(1, 14, 1, 3).setValues([HEADERS.slice(13)])
      .setBackground('#14532D')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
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
    return { ok: false, error: 'Se requiere confirmación de autorización de tratamiento de datos.' };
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
        record: record,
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
        record: updated,
        message: 'Los datos de ' + updated.nombre_nino + ' fueron actualizados correctamente.',
      });
    }

    if (action === 'deliver') {
      const id = String(body.id || '').trim();
      const estado = limpiarTexto_(body.estado_entrega);
      const responsable = limpiarTexto_(body.responsable_entrega).slice(0, 120);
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

      if (existing.estado_entrega === 'Entregado' && !confirmarCambio) {
        return jsonResponse_({
          ok: false,
          status: 409,
          code: 'ALREADY_DELIVERED',
          error: 'El regalo de ' + existing.nombre_nino + ' ya fue marcado como entregado. Confirme si desea modificar o revertir la entrega.',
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
      return jsonResponse_({
        ok: true,
        status: 200,
        record: updated,
        message: 'Estado de entrega actualizado correctamente.',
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
