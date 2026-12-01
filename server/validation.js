const fs = require('node:fs');
const path = require('node:path');

const ubicacionesPath = path.resolve(__dirname, '../docs/data/colombia-ubicaciones.json');
const ubicaciones = JSON.parse(fs.readFileSync(ubicacionesPath, 'utf8'));

const departamentosMap = new Map();
for (const entry of ubicaciones) {
  departamentosMap.set(entry.departamento, new Set(entry.municipios));
}

const TIPOS_DOCUMENTO_VALIDOS = new Set(['RC', 'TI', 'NUIP', 'PPT', 'CE', 'PAS']);
const SEXOS_VALIDOS = new Set(['Niño', 'Niña']);
const ESTADOS_ENTREGA_VALIDOS = new Set(['Pendiente', 'Entregado']);

/**
 * Normalizes Spanish text for duplicate checks and search (lowercase, accents removed, collapsed spaces).
 */
function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Collapses whitespace and strips control characters from user text input.
 */
function cleanText(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Keeps numeric digits only for document numbers and phone numbers.
 */
function cleanDigits(value) {
  return String(value ?? '').replace(/\D+/g, '');
}

const cleanPhone = cleanDigits;

/**
 * Masks document numbers so full IDs are never exposed in screen listings.
 */
function maskDocumentNumber(value) {
  const digits = cleanDigits(value);
  if (!digits) return '—';
  if (digits.length <= 3) return '•••';
  return `${'•'.repeat(Math.max(4, digits.length - 3))}${digits.slice(-3)}`;
}

/**
 * Validates YYYY-MM-DD calendar date and ensures it is not in the future.
 */
function isValidBirthDate(fechaStr, referenceDate = new Date()) {
  const cleaned = cleanText(fechaStr);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return false;
  }

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();

  if (
    year > refYear ||
    (year === refYear && month > refMonth) ||
    (year === refYear && month === refMonth && day > refDay)
  ) {
    return false;
  }

  return year >= refYear - 120;
}

/**
 * Builds deterministic duplicate-detection keys to prevent accidental duplicate registrations.
 * Siblings (different documents and child names with same guardian/phone) remain allowed.
 */
function buildDuplicateKeys({ tipo_documento, numero_documento, nombre_nino, nombre_acudiente, telefono }) {
  const docNorm = `${cleanText(tipo_documento).toUpperCase()}|${cleanDigits(numero_documento)}`;
  const ninoNorm = normalizeText(nombre_nino);
  const acuNorm = normalizeText(nombre_acudiente);
  const telNorm = cleanPhone(telefono);

  return {
    clave_duplicado_doc: docNorm,
    clave_duplicado_tel: `${ninoNorm}|${telNorm}`,
    clave_duplicado_acu: `${ninoNorm}|${acuNorm}`,
  };
}

/**
 * Validates and sanitizes a child registration payload.
 */
function validateNinoInput(raw = {}) {
  const errors = {};

  const tipo_documento = cleanText(raw.tipo_documento).toUpperCase();
  const numero_documento = cleanDigits(raw.numero_documento);
  const nombre_nino = cleanText(raw.nombre_nino);
  const fechaNacimientoRaw = cleanText(raw.fecha_nacimiento);
  const edadRaw = raw.edad;
  const sexo = cleanText(raw.sexo);
  const departamento = cleanText(raw.departamento);
  const municipio = cleanText(raw.municipio);
  const barrio_vereda = cleanText(raw.barrio_vereda);
  const nombre_acudiente = cleanText(raw.nombre_acudiente);
  const telefono = cleanPhone(raw.telefono);
  const observaciones = cleanText(raw.observaciones).slice(0, 500);
  const autorizacion_datos = raw.autorizacion_datos === true || raw.autorizacion_datos === 'true';

  if (!TIPOS_DOCUMENTO_VALIDOS.has(tipo_documento)) {
    errors.tipo_documento = 'Seleccione un tipo de documento válido.';
  }

  if (!/^[0-9]{5,15}$/.test(numero_documento)) {
    errors.numero_documento = 'Ingrese un número de documento numérico válido (entre 5 y 15 dígitos).';
  }

  if (!nombre_nino || nombre_nino.length < 2) {
    errors.nombre_nino = 'Ingrese el nombre completo del niño (mínimo 2 caracteres).';
  } else if (nombre_nino.length > 140) {
    errors.nombre_nino = 'El nombre del niño no debe superar los 140 caracteres.';
  }

  let fecha_nacimiento = '';
  const edad = edadRaw === '' || edadRaw === null || edadRaw === undefined ? NaN : Number(edadRaw);

  if (fechaNacimientoRaw) {
    if (!isValidBirthDate(fechaNacimientoRaw)) {
      errors.fecha_nacimiento = 'Ingrese una fecha de nacimiento válida (no futura).';
    } else {
      fecha_nacimiento = fechaNacimientoRaw;
    }
  }

  if (!Number.isInteger(edad) || edad < 0 || edad > 12) {
    errors.edad = 'La edad permitida para el registro es de 0 a 12 años.';
  }

  if (!SEXOS_VALIDOS.has(sexo)) {
    errors.sexo = 'Seleccione si es Niño o Niña.';
  }

  if (!departamento || !departamentosMap.has(departamento)) {
    errors.departamento = 'Seleccione un departamento válido de la lista.';
  } else {
    const municipiosSet = departamentosMap.get(departamento);
    if (!municipio || !municipiosSet.has(municipio)) {
      errors.municipio = 'Seleccione un municipio válido para el departamento elegido.';
    }
  }

  if (!barrio_vereda || barrio_vereda.length < 2) {
    errors.barrio_vereda = 'Ingrese o seleccione el barrio, corregimiento o vereda.';
  } else if (barrio_vereda.length > 140) {
    errors.barrio_vereda = 'El barrio, corregimiento o vereda no debe superar los 140 caracteres.';
  }

  if (!nombre_acudiente || nombre_acudiente.length < 2) {
    errors.nombre_acudiente = 'Ingrese el nombre del padre, madre o acudiente.';
  } else if (nombre_acudiente.length > 140) {
    errors.nombre_acudiente = 'El nombre del acudiente no debe superar los 140 caracteres.';
  }

  if (!telefono || !/^[0-9]{7,15}$/.test(telefono)) {
    errors.telefono = 'Ingrese un número de contacto numérico válido (entre 7 y 15 dígitos).';
  }

  if (!autorizacion_datos) {
    errors.autorizacion_datos =
      'Debe confirmar la autorización de tratamiento de datos del acudiente para registrar al menor.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const keys = buildDuplicateKeys({
    tipo_documento,
    numero_documento,
    nombre_nino,
    nombre_acudiente,
    telefono,
  });

  return {
    valid: true,
    data: {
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
      ...keys,
    },
  };
}

/**
 * Validates gift delivery update payload.
 */
function validateEntregaInput(raw = {}, fallbackResponsable = '') {
  const errors = {};
  const estado_entrega = cleanText(raw.estado_entrega);
  const responsableRaw = cleanText(raw.responsable_entrega || fallbackResponsable);
  const confirmar_cambio = raw.confirmar_cambio === true || raw.confirmar_cambio === 'true';

  if (!ESTADOS_ENTREGA_VALIDOS.has(estado_entrega)) {
    errors.estado_entrega = 'El estado de entrega debe ser Pendiente o Entregado.';
  }

  if (estado_entrega === 'Entregado') {
    if (!responsableRaw || responsableRaw.length < 2) {
      errors.responsable_entrega = 'Indique el nombre del responsable de la entrega (mínimo 2 caracteres).';
    } else if (responsableRaw.length > 120) {
      errors.responsable_entrega = 'El nombre del responsable no debe superar los 120 caracteres.';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      estado_entrega,
      responsable_entrega: estado_entrega === 'Entregado' ? responsableRaw : '',
      confirmar_cambio,
    },
  };
}

function validateBarrioInput(raw = {}) {
  const nombre = cleanText(raw.nombre);
  const departamento = cleanText(raw.departamento);
  const municipio = cleanText(raw.municipio);

  if (!nombre || nombre.length < 2) {
    return { valid: false, error: 'Ingrese el nombre del barrio, corregimiento o vereda (mínimo 2 caracteres).' };
  }
  if (nombre.length > 120) {
    return { valid: false, error: 'El nombre no debe superar los 120 caracteres.' };
  }
  if (departamento && !departamentosMap.has(departamento)) {
    return { valid: false, error: 'El departamento seleccionado no es válido.' };
  }
  if (municipio && departamento && !departamentosMap.get(departamento).has(municipio)) {
    return { valid: false, error: 'El municipio no corresponde al departamento seleccionado.' };
  }

  return {
    valid: true,
    data: {
      departamento: departamento || '',
      municipio: departamento ? municipio || '' : '',
      nombre,
      nombre_normalizado: normalizeText(nombre),
    },
  };
}

module.exports = {
  ubicaciones,
  departamentosMap,
  TIPOS_DOCUMENTO_VALIDOS,
  SEXOS_VALIDOS,
  ESTADOS_ENTREGA_VALIDOS,
  normalizeText,
  cleanText,
  cleanDigits,
  cleanPhone,
  maskDocumentNumber,
  isValidBirthDate,
  buildDuplicateKeys,
  validateNinoInput,
  validateEntregaInput,
  validateBarrioInput,
};
