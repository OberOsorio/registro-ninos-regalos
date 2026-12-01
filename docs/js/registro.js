(function () {
  const api = window.NavidadAPI;

  const state = {
    ubicaciones: [],
    barriosConfig: [],
    useBarrioDropdown: false,
  };

  const els = {
    btnToggleSnow: document.getElementById('btn-toggle-snow'),
    successBanner: document.getElementById('success-banner'),
    successBannerMsg: document.getElementById('success-banner-msg'),
    btnDismissSuccess: document.getElementById('btn-dismiss-success'),
    formAlert: document.getElementById('form-alert'),
    ninoForm: document.getElementById('nino-form'),

    nombreNino: document.getElementById('nombre_nino'),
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
    }, 3800);
  }

  const DEFAULT_DEPARTAMENTO = 'Córdoba';
  const MAX_EDAD = 12;

  function populateAges() {
    els.edad.innerHTML = '<option value="">Seleccione la edad...</option>';
    for (let age = 0; age <= MAX_EDAD; age += 1) {
      const opt = document.createElement('option');
      opt.value = String(age);
      opt.textContent = `${age} ${age === 1 ? 'año' : 'años'}`;
      els.edad.appendChild(opt);
    }
  }

  function populateDepartamentos() {
    els.departamento.innerHTML = '<option value="">Seleccione un departamento...</option>';
    for (const item of state.ubicaciones) {
      const opt = document.createElement('option');
      opt.value = item.departamento;
      opt.textContent = item.departamento;
      els.departamento.appendChild(opt);
    }
    if (state.ubicaciones.some((u) => u.departamento === DEFAULT_DEPARTAMENTO)) {
      els.departamento.value = DEFAULT_DEPARTAMENTO;
      populateMunicipios(DEFAULT_DEPARTAMENTO);
    }
  }

  function populateMunicipios(departamento) {
    els.municipio.innerHTML = '';
    const entry = state.ubicaciones.find((u) => u.departamento === departamento);
    if (!entry) {
      els.municipio.disabled = true;
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Primero seleccione un departamento...';
      els.municipio.appendChild(opt);
      return;
    }

    els.municipio.disabled = false;
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Seleccione un municipio...';
    els.municipio.appendChild(opt);

    for (const muni of entry.municipios) {
      const o = document.createElement('option');
      o.value = muni;
      o.textContent = muni;
      els.municipio.appendChild(o);
    }
  }

  function getBarrioValue() {
    return state.useBarrioDropdown
      ? els.barrioSelect.value.trim()
      : els.barrioInput.value.trim();
  }

  function setBarrioMode(useDropdown, valueToSet = '') {
    const hasOptions = state.barriosConfig.length > 0;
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
      els.barrioLabel.setAttribute('for', 'barrio_vereda_select');

      els.barrioSelect.innerHTML = '<option value="">Seleccione barrio, corregimiento o vereda...</option>';
      for (const b of state.barriosConfig) {
        const opt = document.createElement('option');
        opt.value = b.nombre;
        opt.textContent = b.nombre;
        els.barrioSelect.appendChild(opt);
      }
      const otherOpt = document.createElement('option');
      otherOpt.value = '__OTRO__';
      otherOpt.textContent = '✏️ Otro (escribir manualmente)...';
      els.barrioSelect.appendChild(otherOpt);

      if (valueToSet && state.barriosConfig.some((b) => b.nombre === valueToSet)) {
        els.barrioSelect.value = valueToSet;
      }
    } else {
      els.barrioSelect.classList.add('hidden');
      els.barrioSelect.required = false;
      els.barrioInput.classList.remove('hidden');
      els.barrioInput.required = true;
      els.barrioLabel.setAttribute('for', 'barrio_vereda_input');
      if (valueToSet !== undefined && valueToSet !== null) {
        els.barrioInput.value = valueToSet;
      }
    }
  }

  async function refreshBarrios() {
    try {
      const { barrios } = await api.listBarrios({
        departamento: els.departamento.value,
        municipio: els.municipio.value,
      });
      state.barriosConfig = barrios || [];
      setBarrioMode(state.barriosConfig.length > 0, '');
    } catch {
      state.barriosConfig = [];
      setBarrioMode(false, els.barrioInput.value);
    }
  }

  function clearErrors() {
    [
      'nombre_nino',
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
      els.nombreNino,
      els.edad,
      els.sexo,
      els.departamento,
      els.municipio,
      els.barrioInput,
      els.barrioSelect,
      els.nombreAcudiente,
      els.telefono,
      els.observaciones,
    ].forEach((el) => el.classList.remove('is-invalid'));

    els.formAlert.classList.add('hidden');
    els.formAlert.textContent = '';
  }

  function showErrors(errors = {}) {
    const map = {
      nombre_nino: els.nombreNino,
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
        if (!firstInvalid) firstInvalid = inputEl;
      }
    });
    if (firstInvalid) firstInvalid.focus();
  }

  function collectAndValidate() {
    const payload = {
      nombre_nino: els.nombreNino.value.trim(),
      edad: els.edad.value === '' ? '' : Number(els.edad.value),
      sexo: els.sexo.value.trim(),
      departamento: els.departamento.value.trim(),
      municipio: els.municipio.value.trim(),
      barrio_vereda: getBarrioValue(),
      nombre_acudiente: els.nombreAcudiente.value.trim(),
      telefono: els.telefono.value.replace(/\D+/g, ''),
      observaciones: els.observaciones.value.trim(),
    };

    const errors = {};
    if (payload.nombre_nino.length < 2) errors.nombre_nino = 'Ingrese el nombre completo del niño.';
    if (
      payload.edad === '' ||
      !Number.isInteger(payload.edad) ||
      payload.edad < 0 ||
      payload.edad > MAX_EDAD
    )
      errors.edad = 'Seleccione una edad de 0 a 12 años.';
    if (!['Niño', 'Niña'].includes(payload.sexo))
      errors.sexo = 'Seleccione si es Niño o Niña.';
    if (!payload.departamento) errors.departamento = 'Seleccione el departamento.';
    if (!payload.municipio) errors.municipio = 'Seleccione el municipio.';
    if (!payload.barrio_vereda || payload.barrio_vereda === '__OTRO__' || payload.barrio_vereda.length < 2)
      errors.barrio_vereda = 'Ingrese o seleccione el barrio, corregimiento o vereda.';
    if (payload.nombre_acudiente.length < 2)
      errors.nombre_acudiente = 'Ingrese el nombre del padre, madre o acudiente.';
    if (!/^[0-9]{7,15}$/.test(payload.telefono))
      errors.telefono = 'Ingrese un número de contacto válido (solo dígitos, entre 7 y 15 números).';

    return { payload, errors, isValid: Object.keys(errors).length === 0 };
  }

  function resetForm() {
    clearErrors();
    els.ninoForm.reset();
    if (state.ubicaciones.some((u) => u.departamento === DEFAULT_DEPARTAMENTO)) {
      els.departamento.value = DEFAULT_DEPARTAMENTO;
      populateMunicipios(DEFAULT_DEPARTAMENTO);
    } else {
      populateMunicipios('');
    }
    refreshBarrios();
  }

  // Eventos
  els.btnToggleSnow.addEventListener('click', () => {
    if (!window.SnowController) return;
    const on = window.SnowController.toggle();
    els.btnToggleSnow.setAttribute('aria-pressed', String(on));
  });

  els.departamento.addEventListener('change', () => {
    populateMunicipios(els.departamento.value);
    refreshBarrios();
  });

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
    els.nombreNino.focus();
  });

  els.ninoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    els.successBanner.classList.add('hidden');

    const { payload, errors, isValid } = collectAndValidate();
    if (!isValid) {
      showErrors(errors);
      els.formAlert.textContent = 'Por favor complete todos los campos obligatorios marcados en rojo.';
      els.formAlert.className = 'inline-alert inline-alert-error';
      return;
    }

    els.btnSubmitNino.disabled = true;
    try {
      const res = await api.createNino(payload);
      resetForm();
      els.successBannerMsg.textContent =
        res.message || 'El niño fue registrado correctamente para recibir su regalo navideño.';
      els.successBanner.classList.remove('hidden');
      els.successBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast(res.message || '¡Niño registrado correctamente!', 'success');
    } catch (err) {
      if (err.errors) showErrors(err.errors);
      els.formAlert.textContent = err.message || 'No se pudo guardar el registro.';
      els.formAlert.className = 'inline-alert inline-alert-error';
      showToast(err.message || 'No se pudo guardar el registro.', 'error');
    } finally {
      els.btnSubmitNino.disabled = false;
    }
  });

  async function init() {
    populateAges();
    try {
      const { ubicaciones } = await api.getUbicaciones();
      state.ubicaciones = ubicaciones || [];
      populateDepartamentos();
      await refreshBarrios();
    } catch (err) {
      showToast('No se pudieron cargar las ubicaciones.', 'error');
    }
  }

  init();
})();
