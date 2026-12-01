(function () {
  const api = window.NavidadAPI;

  const state = {
    ubicaciones: [],
    barriosCatalog: {},
    barriosConfig: [],
    useBarrioDropdown: true,
  };

  const DEFAULT_DEPARTAMENTO = 'Córdoba';
  const MAX_EDAD = 12;

  const els = {
    btnToggleSnow: document.getElementById('btn-toggle-snow'),
    successBanner: document.getElementById('success-banner'),
    successBannerMsg: document.getElementById('success-banner-msg'),
    btnDismissSuccess: document.getElementById('btn-dismiss-success'),
    formAlert: document.getElementById('form-alert'),
    ninoForm: document.getElementById('nino-form'),

    tipoDocumento: document.getElementById('tipo_documento'),
    numeroDocumento: document.getElementById('numero_documento'),
    nombreNino: document.getElementById('nombre_nino'),
    fechaNacimiento: document.getElementById('fecha_nacimiento'),
    edad: document.getElementById('edad'),
    sexo: document.getElementById('sexo'),
    departamento: document.getElementById('departamento'),
    municipio: document.getElementById('municipio'),
    barrioLabel: document.getElementById('barrio_vereda_label'),
    barrioInput: document.getElementById('barrio_vereda_input'),
    barrioSelect: document.getElementById('barrio_vereda_select'),
    btnToggleBarrioMode: document.getElementById('btn-toggle-barrio-mode'),
    nombreAcudiente: document.getElementById('nombre_acudiente'),
    telefono: document.getElementById('telefono'),
    observaciones: document.getElementById('observaciones'),

    btnSubmitNino: document.getElementById('btn-submit-nino'),
    btnLimpiarForm: document.getElementById('btn-limpiar-form'),
    toastContainer: document.getElementById('toast-container'),
  };

  if (els.fechaNacimiento) {
    els.fechaNacimiento.max = new Date().toISOString().slice(0, 10);
  }

  function showToast(message, type = 'success') {
    while (els.toastContainer.children.length >= 2) {
      els.toastContainer.firstElementChild.remove();
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'success' ? '🎁' : type === 'error' ? '⚠️' : '🎄';
    const iconSpan = document.createElement('span');
    iconSpan.textContent = icon;
    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    toast.append(iconSpan, textSpan);
    els.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 4200);
  }

  function formatEdad(edad) {
    return `${edad} ${Number(edad) === 1 ? 'año' : 'años'}`;
  }

  function setEdadDisplay(age) {
    if (!els.edad) return;
    if (age === '' || age === null || age === undefined || Number.isNaN(Number(age))) {
      els.edad.value = '';
      delete els.edad.dataset.ageValue;
      return;
    }
    const num = Number(age);
    els.edad.dataset.ageValue = String(num);
    els.edad.value = formatEdad(num);
  }

  function getEdadValue() {
    if (!els.edad) return '';
    const raw = els.edad.dataset.ageValue;
    if (raw === undefined || raw === '') return '';
    return Number(raw);
  }

  function calculateAgeFromBirthDate(fechaStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fechaStr || '').trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    const today = new Date();
    let age = today.getFullYear() - year;
    const monthDiff = today.getMonth() + 1 - month;
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
      age -= 1;
    }
    return age;
  }

  function syncAgeFromBirthDate() {
    if (!els.fechaNacimiento || !els.edad) return;
    const val = els.fechaNacimiento.value.trim();
    const errFecha = document.getElementById('err-fecha_nacimiento');
    const errEdad = document.getElementById('err-edad');

    if (errFecha) errFecha.textContent = '';
    els.fechaNacimiento.classList.remove('is-invalid');

    if (!val) {
      setEdadDisplay('');
      return;
    }

    const age = calculateAgeFromBirthDate(val);
    if (age === null || age < 0) {
      setEdadDisplay('');
      if (errFecha) errFecha.textContent = 'Ingrese una fecha de nacimiento válida (no futura).';
      els.fechaNacimiento.classList.add('is-invalid');
      return;
    }

    if (age > MAX_EDAD) {
      setEdadDisplay('');
      if (errFecha) {
        errFecha.textContent = `La fecha ingresada corresponde a ${age} años. Solo se permiten niños de 0 a ${MAX_EDAD} años.`;
      }
      els.fechaNacimiento.classList.add('is-invalid');
      return;
    }

    setEdadDisplay(age);
    els.edad.classList.remove('is-invalid');
    if (errEdad) errEdad.textContent = '';
  }

  if (els.fechaNacimiento) {
    els.fechaNacimiento.addEventListener('change', syncAgeFromBirthDate);
    els.fechaNacimiento.addEventListener('input', syncAgeFromBirthDate);
  }

  function populateDepartamentos() {
    els.departamento.value = DEFAULT_DEPARTAMENTO;
    populateMunicipios(DEFAULT_DEPARTAMENTO);
  }

  function populateMunicipios(departamento) {
    els.municipio.innerHTML = '';
    const entry = state.ubicaciones.find((u) => u.departamento === departamento);
    if (!entry) {
      els.municipio.disabled = true;
      const ph = document.createElement('option');
      ph.value = '';
      ph.textContent = 'Seleccione un municipio...';
      els.municipio.appendChild(ph);
      return;
    }

    els.municipio.disabled = false;
    const ph = document.createElement('option');
    ph.value = '';
    ph.textContent = 'Seleccione un municipio...';
    els.municipio.appendChild(ph);

    for (const muni of entry.municipios) {
      const opt = document.createElement('option');
      opt.value = muni;
      opt.textContent = muni;
      els.municipio.appendChild(opt);
    }
  }

  function getBarrioValue() {
    return state.useBarrioDropdown ? els.barrioSelect.value.trim() : els.barrioInput.value.trim();
  }

  function buildBarrioGroups(municipio) {
    const entry = municipio && state.barriosCatalog ? state.barriosCatalog[municipio] : null;
    const seen = new Set();
    const normKey = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const groups = [];
    const pushGroup = (label, list) => {
      const items = [];
      for (const raw of list || []) {
        const name = String(raw || '').trim();
        const k = normKey(name);
        if (!name || seen.has(k)) continue;
        seen.add(k);
        items.push(name);
      }
      if (items.length > 0) groups.push({ label, items });
    };

    if (entry) {
      pushGroup('Barrios y cabecera urbana', entry.barrios);
      pushGroup('Corregimientos y centros poblados', entry.corregimientos);
      pushGroup('Veredas', entry.veredas);
    }

    const customNames = (state.barriosConfig || []).map((b) => b && b.nombre).filter(Boolean);
    pushGroup('Otras ubicaciones agregadas', customNames);

    const allNames = groups.flatMap((g) => g.items);
    return { groups, allNames };
  }

  function setBarrioMode(useDropdown, valueToSet = '') {
    const municipio = els.municipio.value.trim();
    const { groups, allNames } = buildBarrioGroups(municipio);
    const hasOptions = Boolean(municipio) && allNames.length > 0;

    if (!municipio) {
      state.useBarrioDropdown = true;
      els.btnToggleBarrioMode.classList.add('hidden');
      els.barrioInput.classList.add('hidden');
      els.barrioInput.required = false;
      els.barrioInput.value = '';
      els.barrioSelect.classList.remove('hidden');
      els.barrioSelect.required = true;
      els.barrioSelect.disabled = true;
      els.barrioSelect.innerHTML = '<option value="">Primero seleccione un municipio...</option>';
      els.barrioLabel.setAttribute('for', 'barrio_vereda_select');
      return;
    }

    state.useBarrioDropdown = Boolean(useDropdown && hasOptions);

    if (hasOptions) {
      els.btnToggleBarrioMode.classList.remove('hidden');
      els.btnToggleBarrioMode.textContent = state.useBarrioDropdown
        ? 'Escribir manualmente'
        : 'Usar lista desplegable';
    } else {
      els.btnToggleBarrioMode.classList.add('hidden');
    }

    if (state.useBarrioDropdown) {
      els.barrioInput.classList.add('hidden');
      els.barrioInput.required = false;
      els.barrioSelect.classList.remove('hidden');
      els.barrioSelect.required = true;
      els.barrioSelect.disabled = false;
      els.barrioLabel.setAttribute('for', 'barrio_vereda_select');

      els.barrioSelect.innerHTML =
        '<option value="">Seleccione barrio, corregimiento o vereda...</option>';

      for (const group of groups) {
        const optgroup = document.createElement('optgroup');
        optgroup.label = group.label;
        for (const name of group.items) {
          const opt = document.createElement('option');
          opt.value = name;
          opt.textContent = name;
          optgroup.appendChild(opt);
        }
        els.barrioSelect.appendChild(optgroup);
      }

      const otherOpt = document.createElement('option');
      otherOpt.value = '__OTRO__';
      otherOpt.textContent = '✏️ Otro (escribir manualmente)...';
      els.barrioSelect.appendChild(otherOpt);

      if (valueToSet && allNames.includes(valueToSet)) {
        els.barrioSelect.value = valueToSet;
      }
    } else {
      els.barrioSelect.classList.add('hidden');
      els.barrioSelect.required = false;
      els.barrioSelect.disabled = false;
      els.barrioInput.classList.remove('hidden');
      els.barrioInput.required = true;
      els.barrioLabel.setAttribute('for', 'barrio_vereda_input');
      if (valueToSet !== undefined && valueToSet !== null) {
        els.barrioInput.value = valueToSet;
      }
    }
  }

  let barriosReqSeq = 0;

  async function refreshBarrios(preserveValue = '') {
    const seq = ++barriosReqSeq;
    const municipio = els.municipio.value.trim();

    // Render inmediato (0 ms) desde el catálogo oficial de Córdoba
    if (!municipio) {
      state.barriosConfig = [];
      setBarrioMode(true, '');
      return;
    }

    const initialVal = preserveValue || (state.useBarrioDropdown ? '' : els.barrioInput.value.trim());
    const { allNames: initialNames } = buildBarrioGroups(municipio);
    const initialMatches = !initialVal || initialNames.includes(initialVal);
    setBarrioMode(initialMatches, initialVal);

    // Opcionalmente fusionar ubicaciones adicionales configuradas en Google Sheets
    try {
      const { barrios } = await api.listBarrios({
        departamento: DEFAULT_DEPARTAMENTO,
        municipio,
      });
      if (seq !== barriosReqSeq) return;
      const customList = barrios || [];
      if (customList.length === 0 && state.barriosConfig.length === 0) return;
      state.barriosConfig = customList;
      const currentVal = preserveValue || getBarrioValue();
      const { allNames } = buildBarrioGroups(municipio);
      const matchesList = !currentVal || allNames.includes(currentVal);
      setBarrioMode(matchesList, currentVal);
    } catch {
      if (seq !== barriosReqSeq) return;
      state.barriosConfig = [];
    }
  }

  function clearErrors() {
    [
      'tipo_documento',
      'numero_documento',
      'nombre_nino',
      'fecha_nacimiento',
      'edad',
      'sexo',
      'departamento',
      'municipio',
      'barrio_vereda',
      'nombre_acudiente',
      'telefono',
      'observaciones',
    ].forEach((id) => {
      const el = document.getElementById(`err-${id}`);
      if (el) el.textContent = '';
    });

    [
      els.tipoDocumento,
      els.numeroDocumento,
      els.nombreNino,
      els.fechaNacimiento,
      els.edad,
      els.sexo,
      els.departamento,
      els.municipio,
      els.barrioInput,
      els.barrioSelect,
      els.nombreAcudiente,
      els.telefono,
      els.observaciones,
    ].forEach((el) => el && el.classList.remove('is-invalid'));

    els.formAlert.classList.add('hidden');
    els.formAlert.textContent = '';
  }

  function showErrors(errors = {}) {
    const map = {
      tipo_documento: els.tipoDocumento,
      numero_documento: els.numeroDocumento,
      nombre_nino: els.nombreNino,
      fecha_nacimiento: els.fechaNacimiento,
      edad: els.edad,
      sexo: els.sexo,
      departamento: els.departamento,
      municipio: els.municipio,
      barrio_vereda: state.useBarrioDropdown ? els.barrioSelect : els.barrioInput,
      nombre_acudiente: els.nombreAcudiente,
      telefono: els.telefono,
      observaciones: els.observaciones,
    };

    let firstInvalid = null;
    Object.entries(errors).forEach(([field, msg]) => {
      const errEl = document.getElementById(`err-${field}`);
      if (errEl) errEl.textContent = msg;
      const inputEl = map[field];
      if (inputEl) {
        inputEl.classList.add('is-invalid');
        const focusTarget = field === 'edad' ? els.fechaNacimiento : inputEl;
        if (!firstInvalid && focusTarget && !focusTarget.disabled) firstInvalid = focusTarget;
      }
    });
    if (firstInvalid) firstInvalid.focus();
  }

  function collectAndValidate() {
    const fechaNacimiento = els.fechaNacimiento.value.trim();
    const errors = {};

    let edadVal = '';
    if (!fechaNacimiento) {
      errors.fecha_nacimiento = 'Seleccione la fecha de nacimiento para calcular la edad.';
      setEdadDisplay('');
    } else if (!api.isValidBirthDate(fechaNacimiento)) {
      errors.fecha_nacimiento = 'Ingrese una fecha de nacimiento válida (no futura).';
      setEdadDisplay('');
    } else {
      const calculated = calculateAgeFromBirthDate(fechaNacimiento);
      if (calculated === null || calculated < 0) {
        errors.fecha_nacimiento = 'Ingrese una fecha de nacimiento válida (no futura).';
        setEdadDisplay('');
      } else if (calculated > MAX_EDAD) {
        errors.fecha_nacimiento = `La fecha ingresada corresponde a ${calculated} años. Solo se permiten niños de 0 a ${MAX_EDAD} años.`;
        setEdadDisplay('');
      } else {
        edadVal = calculated;
        setEdadDisplay(calculated);
      }
    }

    const payload = {
      tipo_documento: els.tipoDocumento.value.trim(),
      numero_documento: els.numeroDocumento.value.replace(/\D+/g, ''),
      nombre_nino: els.nombreNino.value.trim(),
      fecha_nacimiento: fechaNacimiento,
      edad: edadVal,
      sexo: els.sexo.value.trim(),
      departamento: DEFAULT_DEPARTAMENTO,
      municipio: els.municipio.value.trim(),
      barrio_vereda: getBarrioValue(),
      nombre_acudiente: els.nombreAcudiente.value.trim(),
      telefono: els.telefono.value.replace(/\D+/g, ''),
      observaciones: els.observaciones.value.trim(),
    };

    if (!payload.tipo_documento) {
      errors.tipo_documento = 'Seleccione el tipo de documento.';
    }
    if (!/^[0-9]{5,15}$/.test(payload.numero_documento)) {
      errors.numero_documento = 'Ingrese un número de documento numérico válido (5 a 15 dígitos).';
    }
    if (payload.nombre_nino.length < 2) errors.nombre_nino = 'Ingrese el nombre completo del niño.';
    if (
      !errors.fecha_nacimiento &&
      (payload.edad === '' ||
        !Number.isInteger(payload.edad) ||
        payload.edad < 0 ||
        payload.edad > MAX_EDAD)
    ) {
      errors.edad = 'La edad permitida para el registro es de 0 a 12 años.';
    }
    if (!['Niño', 'Niña'].includes(payload.sexo)) {
      errors.sexo = 'Seleccione si es Niño o Niña.';
    }
    if (!payload.departamento) errors.departamento = 'Seleccione el departamento.';
    if (!payload.municipio) errors.municipio = 'Seleccione el municipio.';
    if (!payload.barrio_vereda || payload.barrio_vereda === '__OTRO__' || payload.barrio_vereda.length < 2) {
      errors.barrio_vereda = 'Ingrese o seleccione el barrio, corregimiento o vereda.';
    }
    if (payload.nombre_acudiente.length < 2) {
      errors.nombre_acudiente = 'Ingrese el nombre del padre, madre o acudiente.';
    }
    if (!/^[0-9]{7,15}$/.test(payload.telefono)) {
      errors.telefono = 'Ingrese un número de contacto válido (solo dígitos, entre 7 y 15 números).';
    }

    return { payload, errors, isValid: Object.keys(errors).length === 0 };
  }

  function resetForm() {
    clearErrors();
    els.ninoForm.reset();
    setEdadDisplay('');
    els.departamento.value = DEFAULT_DEPARTAMENTO;
    populateMunicipios(DEFAULT_DEPARTAMENTO);
    refreshBarrios();
  }

  // Eventos
  if (els.btnToggleSnow) {
    els.btnToggleSnow.addEventListener('click', () => {
      if (!window.SnowController) return;
      const on = window.SnowController.toggle();
      els.btnToggleSnow.setAttribute('aria-pressed', String(on));
    });
  }

  els.municipio.addEventListener('change', () => {
    refreshBarrios();
  });

  els.barrioSelect.addEventListener('change', () => {
    if (els.barrioSelect.value === '__OTRO__') {
      setBarrioMode(false, '');
      els.barrioInput.focus();
    }
  });

  els.btnToggleBarrioMode.addEventListener('click', () => {
    setBarrioMode(!state.useBarrioDropdown, getBarrioValue());
  });

  els.numeroDocumento.addEventListener('input', () => {
    const clean = els.numeroDocumento.value.replace(/\D+/g, '');
    if (els.numeroDocumento.value !== clean) els.numeroDocumento.value = clean;
  });

  els.telefono.addEventListener('input', () => {
    const clean = els.telefono.value.replace(/\D+/g, '');
    if (els.telefono.value !== clean) els.telefono.value = clean;
  });

  els.btnLimpiarForm.addEventListener('click', () => {
    resetForm();
    els.successBanner.classList.add('hidden');
    showToast('Formulario limpio y listo para un nuevo registro.', 'info');
  });

  els.btnDismissSuccess.addEventListener('click', () => {
    els.successBanner.classList.add('hidden');
    els.tipoDocumento.focus();
  });

  let isSubmitting = false;

  els.ninoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    clearErrors();
    els.successBanner.classList.add('hidden');

    const { payload, errors, isValid } = collectAndValidate();
    if (!isValid) {
      showErrors(errors);
      els.formAlert.textContent = 'Por favor complete todos los campos obligatorios marcados en rojo.';
      els.formAlert.className = 'inline-alert inline-alert-error';
      return;
    }

    isSubmitting = true;
    els.btnSubmitNino.disabled = true;
    try {
      const res = await api.createNino(payload);
      // Confirmar únicamente cuando el backend y Google Sheets respondieron OK
      if (!res || res.ok !== true) {
        throw new Error('No se recibió confirmación del guardado en Google Sheets.');
      }
      const registeredChildName = payload.nombre_nino;
      resetForm();

      if (
        window.ChristmasCelebration &&
        typeof window.ChristmasCelebration.open === 'function'
      ) {
        window.ChristmasCelebration.open(registeredChildName, {
          autoCloseMs: 9000,
          onRegisterAnother: () => {
            resetForm();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            els.tipoDocumento.focus();
          },
        });
      } else {
        if (window.SnowController && typeof window.SnowController.celebrate === 'function') {
          window.SnowController.celebrate();
        }
        els.successBannerMsg.textContent =
          res.message || 'El niño fue registrado correctamente para recibir su regalo navideño.';
        els.successBanner.classList.remove('hidden');
        els.successBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast(res.message || '¡Niño registrado correctamente!', 'success');
      }
    } catch (err) {
      if (err.errors) showErrors(err.errors);
      const msg =
        err && err.message && !String(err.message).includes('Failed to fetch')
          ? err.message
          : 'Error de conexión con el servidor de Google Sheets. Sus datos no se guardaron; intente nuevamente.';
      els.formAlert.textContent = msg;
      els.formAlert.className = 'inline-alert inline-alert-error';
      els.formAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      showToast(msg, 'error');
    } finally {
      isSubmitting = false;
      els.btnSubmitNino.disabled = false;
    }
  });

  async function init() {
    try {
      const [{ ubicaciones }, barriosCatalog] = await Promise.all([
        api.getUbicaciones(),
        api.getCordobaBarrios ? api.getCordobaBarrios() : Promise.resolve({}),
      ]);
      state.ubicaciones = ubicaciones || [];
      state.barriosCatalog = barriosCatalog || {};
      populateDepartamentos();
      await refreshBarrios();
    } catch {
      showToast('No se pudieron cargar las ubicaciones.', 'error');
    }
  }

  init();
})();
