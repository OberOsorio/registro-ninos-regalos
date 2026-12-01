const fs = require('node:fs');
const path = require('node:path');

const ubicacionesPath = path.resolve(__dirname, '../docs/data/colombia-ubicaciones.json');
const ubicaciones = JSON.parse(fs.readFileSync(ubicacionesPath, 'utf8'));

const departamentosMap = new Map();
for (const entry of ubicaciones) {
  departamentosMap.set(entry.departamento, new Set(entry.municipios));
}

const SEXOS_VALIDOS = new Set(['Masculino', 'Femenino']);

/**
 * Normalizes strings for accent-insensitive, case-insensitive, whitespace-collapsed comparisons.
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
 * Collapses extra internal spaces and trims user text inputs cleanly.
 */
function cleanText(value) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips non-digit characters from phone numbers so users can type cleanly.
 */
function cleanPhone(value) {
  return String(value ?? '').replace(/\D+/g, '');
}

/**
 * Builds deterministic duplicate-detection keys to prevent accidental duplicate child registrations.
 * Siblings (different child names with same guardian/phone) remain allowed.
 */
function buildDuplicateKeys({ nombre_nino, nombre_acudiente, telefono }) {
  const ninoNorm = normalizeText(nombre_nino);
  const acuNorm = normalizeText(nombre_acudiente);
  const telNorm = cleanPhone(telefono);

  return {
    clave_duplicado_tel: `${ninoNorm}|${telNorm}`,
    clave_duplicado_acu: `${ninoNorm}|${acuNorm}`,
  };
}

/**
 * Validates and sanitizes a child registration payload.
 */
function validateNinoInput(raw = {}) {
  const errors = {};

  const nombre_nino = cleanText(raw.nombre_nino);
  const edadRaw = raw.edad;
  const sexo = cleanText(raw.sexo);
  const departamento = cleanText(raw.departamento);
  const municipio = cleanText(raw.municipio);
  const barrio_vereda = cleanText(raw.barrio_vereda);
  const nombre_acudiente = cleanText(raw.nombre_acudiente);
  const telefono = cleanPhone(raw.telefono);
  const observaciones = cleanText(raw.observaciones).slice(0, 500);

  if (!nombre_nino || nombre_nino.length < 2) {
    errors.nombre_nino = 'Ingrese el nombre completo del niño (mínimo 2 caracteres).';
  } else if (nombre_nino.length > 140) {
    errors.nombre_nino = 'El nombre del niño no debe superar los 140 caracteres.';
  }

  const edad = edadRaw === '' || edadRaw === null || edadRaw === undefined ? NaN : Number(edadRaw);
  if (!Number.isInteger(edad) || edad < 0 || edad > 17) {
    errors.edad = 'Seleccione una edad válida entre 0 y 17 años.';
  }

  if (!SEXOS_VALIDOS.has(sexo)) {
    errors.sexo = 'Seleccione el sexo (Masculino o Femenino).';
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

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const keys = buildDuplicateKeys({ nombre_nino, nombre_acudiente, telefono });

  return {
    valid: true,
    data: {
      nombre_nino,
      edad,
      sexo,
      departamento,
      municipio,
      barrio_vereda,
      nombre_acudiente,
      telefono,
      observaciones,
      ...keys,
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
  normalizeText,
  cleanText,
  cleanPhone,
  buildDuplicateKeys,
  validateNinoInput,
  validateBarrioInput,
};
