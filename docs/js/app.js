(function () {
  const api = window.NavidadAPI;

  const state = {
    session: null,
    ubicaciones: [],
    barriosCatalog: {},
    barriosConfig: [],
    useBarrioDropdown: true,
    registros: [],
    stats: {
      total: 0,
      de0a5: 0,
      de6a12: 0,
      pendientes: 0,
      entregados: 0,
      porcentajeEntregados: 0,
    },
    filterOptions: {
      departamentos: [],
      municipios: [],
      municipiosPorDepartamento: {},
      barrios: [],
    },
    filters: {
      search: '',
      edad: '',
      sexo: '',
      departamento: '',
      municipio: '',
      barrio_vereda: '',
      estado_entrega: '',
      sort: 'recientes',
    },
    pagination: {
      page: 1,
      pageSize: 15,
      totalItems: 0,
      totalPages: 1,
    },
    editingId: null,
    deletingRecord: null,
    detailRecord: null,
    detailShowFullDoc: false,
    entregaRecord: null,
    privacyMode: false,
  };

  const els = {
    // Topbar y vistas
    adminTopbar: document.getElementById('admin-topbar'),
    dbProviderText: document.getElementById('db-provider-text'),
    btnToggleSnow: document.getElementById('btn-toggle-snow'),
    btnTogglePrivacy: document.getElementById('btn-toggle-privacy'),
    privacyBtnLabel: document.getElementById('privacy-btn-label'),
    btnLogout: document.getElementById('btn-logout'),
    authView: document.getElementById('auth-view'),
    appView: document.getElementById('app-view'),

    // Login
    loginForm: document.getElementById('login-form'),
    loginUsuario: document.getElementById('login-usuario'),
    loginClave: document.getElementById('login-clave'),
    btnTogglePass: document.getElementById('btn-toggle-pass'),
    loginError: document.getElementById('login-error'),
    btnLoginSubmit: document.getElementById('btn-login-submit'),

    // 5 Estadísticas + Progreso de entrega
    statTotal: document.getElementById('stat-total'),
    statTotalMeta: document.getElementById('stat-total-meta'),
    stat0a5: document.getElementById('stat-0-5'),
    stat0a5Meta: document.getElementById('stat-0-5-meta'),
    stat6a12: document.getElementById('stat-6-12'),
    stat6a12Meta: document.getElementById('stat-6-12-meta'),
    statPendientes: document.getElementById('stat-pendientes'),
    statPendientesMeta: document.getElementById('stat-pendientes-meta'),
    statEntregados: document.getElementById('stat-entregados'),
    statEntregadosMeta: document.getElementById('stat-entregados-meta'),
    statCards: document.querySelectorAll('.stat-card'),
    progressPercentage: document.getElementById('progress-percentage'),
    progressTrack: document.getElementById('progress-track'),
    progressBarFill: document.getElementById('progress-bar-fill'),
    progressSummary: document.getElementById('progress-summary'),

    // Formulario
    registroSection: document.getElementById('registro-section'),
    ninoForm: document.getElementById('nino-form'),
    editingId: document.getElementById('editing-id'),
    editBanner: document.getElementById('edit-mode-banner'),
    editBannerLabel: document.getElementById('edit-banner-label'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),
    formAlert: document.getElementById('form-alert'),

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
    btnConfigBarrios: document.getElementById('btn-config-barrios'),
    nombreAcudiente: document.getElementById('nombre_acudiente'),
    telefono: document.getElementById('telefono'),
    observaciones: document.getElementById('observaciones'),

    btnSubmitNino: document.getElementById('btn-submit-nino'),
    btnSubmitLabel: document.getElementById('btn-submit-label'),
    btnLimpiarForm: document.getElementById('btn-limpiar-form'),
    btnConsultarRegistrados: document.getElementById('btn-consultar-registrados'),

    // Listado, filtros y paginación
    listadoSection: document.getElementById('listado-section'),
    listadoCounter: document.getElementById('listado-counter'),
    btnExportExcel: document.getElementById('btn-export-excel'),
    btnPrintList: document.getElementById('btn-print-list'),
    filterSearch: document.getElementById('filter-search'),
    filterEdad: document.getElementById('filter-edad'),
    filterEdadExact: document.getElementById('filter-edad-exact'),
    filterSexo: document.getElementById('filter-sexo'),
    filterEntrega: document.getElementById('filter-entrega'),
    filterDepartamento: document.getElementById('filter-departamento'),
    filterMunicipio: document.getElementById('filter-municipio'),
    filterUbicacion: document.getElementById('filter-ubicacion'),
    filterOrden: document.getElementById('filter-orden'),
    btnClearFilters: document.getElementById('btn-clear-filters'),
    ninosTbody: document.getElementById('ninos-tbody'),
    ninosTable: document.getElementById('ninos-table'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptyDesc: document.getElementById('empty-desc'),
    btnEmptyResetFilters: document.getElementById('btn-empty-reset-filters'),
    printMeta: document.getElementById('print-meta'),

    paginationBar: document.getElementById('pagination-bar'),
    paginationInfo: document.getElementById('pagination-info'),
    pageSizeSelect: document.getElementById('page-size-select'),
    btnPagePrev: document.getElementById('btn-page-prev'),
    paginationPages: document.getElementById('pagination-pages'),
    btnPageNext: document.getElementById('btn-page-next'),

    // Modal detalle individual
    detailModal: document.getElementById('detail-modal'),
    detailModalTitle: document.getElementById('detail-modal-title'),
    detailModalSubtitle: document.getElementById('detail-modal-subtitle'),
    detailModalBody: document.getElementById('detail-modal-body'),
    btnDetailClose: document.getElementById('btn-detail-close'),
    btnDetailToggleDoc: document.getElementById('btn-detail-toggle-doc'),
    btnDetailEntrega: document.getElementById('btn-detail-entrega'),
    btnDetailEdit: document.getElementById('btn-detail-edit'),

    // Modal control de entrega
    entregaModal: document.getElementById('entrega-modal'),
    entregaModalTitle: document.getElementById('entrega-modal-title'),
    entregaModalDesc: document.getElementById('entrega-modal-desc'),
    entregaSummaryBox: document.getElementById('entrega-summary-box'),
    entregaAlreadyWarning: document.getElementById('entrega-already-warning'),
    entregaForm: document.getElementById('entrega-form'),
    entregaEstado: document.getElementById('entrega-estado'),
    entregaResponsableGroup: document.getElementById('entrega-responsable-group'),
    entregaResponsable: document.getElementById('entrega-responsable'),
    errEntregaResponsable: document.getElementById('err-entrega-responsable'),
    entregaConfirmWrapper: document.getElementById('entrega-confirm-wrapper'),
    entregaConfirmChange: document.getElementById('entrega-confirm-change'),
    entregaError: document.getElementById('entrega-error'),
    btnEntregaClose: document.getElementById('btn-entrega-close'),
    btnEntregaCancel: document.getElementById('btn-entrega-cancel'),
    btnEntregaConfirm: document.getElementById('btn-entrega-confirm'),

    // Modal eliminar
    deleteModal: document.getElementById('delete-modal'),
    deleteSummary: document.getElementById('delete-modal-summary'),
    btnDeleteCancel: document.getElementById('btn-delete-cancel'),
    btnDeleteConfirm: document.getElementById('btn-delete-confirm'),

    // Modal configurar barrios
    barriosModal: document.getElementById('barrios-modal'),
    btnBarriosClose: document.getElementById('btn-barrios-close'),
    barrioAddForm: document.getElementById('barrio-add-form'),
    barrioNewNombre: document.getElementById('barrio-new-nombre'),
    barrioScopeCurrent: document.getElementById('barrio-scope-current'),
    barrioScopeLabel: document.getElementById('barrio-scope-label'),
    barriosModalError: document.getElementById('barrios-modal-error'),
    barriosConfigList: document.getElementById('barrios-config-list'),
    barriosConfigEmpty: document.getElementById('barrios-config-empty'),

    toastContainer: document.getElementById('toast-container'),
  };

  const DEFAULT_DEPARTAMENTO = 'Córdoba';
  const MAX_EDAD = 12;

  if (els.fechaNacimiento) {
    els.fechaNacimiento.max = new Date().toISOString().slice(0, 10);
  }

  // ==========================================================================
  // Utilidades
  // ==========================================================================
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
    }, 4000);
  }

  function formatDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return String(isoString);
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  }

  function formatShortDate(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return String(isoString);
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(d);
  }

  function formatEdad(edad) {
    return `${edad} ${Number(edad) === 1 ? 'año' : 'años'}`;
  }

  function maskName(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/);
    if (parts.length <= 1) return fullName;
    return `${parts[0]} ${parts.slice(1).map((p) => `${p[0]}.`).join(' ')}`;
  }

  function maskPhone(phone) {
    const str = String(phone || '');
    if (str.length <= 4) return '••••';
    return `${str.slice(0, 3)}••••${str.slice(-2)}`;
  }

  function maskDocument(docNumber) {
    const str = String(docNumber || '').replace(/\D+/g, '');
    if (!str) return '—';
    if (str.length <= 3) return '•••';
    return `${'•'.repeat(Math.max(4, str.length - 3))}${str.slice(-3)}`;
  }

  function populateAgeSelects() {
    els.filterEdadExact.innerHTML = '';

    for (let age = 0; age <= MAX_EDAD; age += 1) {
      const label = formatEdad(age);
      const optFilter = document.createElement('option');
      optFilter.value = String(age);
      optFilter.textContent = label;
      els.filterEdadExact.appendChild(optFilter);
    }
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

  function populateMunicipios(departamento, selectedMunicipio = '') {
    els.municipio.innerHTML = '';
    const entry = state.ubicaciones.find((u) => u.departamento === departamento);

    if (!entry) {
      els.municipio.disabled = true;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Seleccione un municipio...';
      els.municipio.appendChild(placeholder);
      return;
    }

    els.municipio.disabled = false;
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Seleccione un municipio...';
    els.municipio.appendChild(placeholder);

    for (const muni of entry.municipios) {
      const opt = document.createElement('option');
      opt.value = muni;
      opt.textContent = muni;
      els.municipio.appendChild(opt);
    }

    if (selectedMunicipio && entry.municipios.includes(selectedMunicipio)) {
      els.municipio.value = selectedMunicipio;
    }
  }

  // ==========================================================================
  // Barrio, corregimiento o vereda (texto o lista desplegable configurable)
  // ==========================================================================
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
      renderBarrioDropdownOptions(groups, allNames, valueToSet);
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

  function renderBarrioDropdownOptions(groups, allNames, selectedValue = '') {
    els.barrioSelect.innerHTML =
      '<option value="">Seleccione barrio, corregimiento o vereda...</option>';

    for (const group of groups) {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.label;
      for (const nombre of group.items) {
        const opt = document.createElement('option');
        opt.value = nombre;
        opt.textContent = nombre;
        optgroup.appendChild(opt);
      }
      els.barrioSelect.appendChild(optgroup);
    }

    const customOpt = document.createElement('option');
    customOpt.value = '__OTRO__';
    customOpt.textContent = '✏️ Otro (escribir manualmente)...';
    els.barrioSelect.appendChild(customOpt);

    if (selectedValue && allNames.includes(selectedValue)) {
      els.barrioSelect.value = selectedValue;
    } else if (selectedValue) {
      setBarrioMode(false, selectedValue);
    }
  }

  let barriosSeq = 0;

  async function refreshApplicableBarrios(preserveValue = '') {
    const seq = ++barriosSeq;
    const municipio = els.municipio.value.trim();

    if (!municipio) {
      state.barriosConfig = [];
      setBarrioMode(true, '');
      return;
    }

    const initialVal = preserveValue || (state.useBarrioDropdown ? '' : els.barrioInput.value.trim());
    const { allNames: initialNames } = buildBarrioGroups(municipio);
    const initialMatches = !initialVal || initialNames.includes(initialVal);
    setBarrioMode(initialMatches, initialVal);

    try {
      const { barrios } = await api.listBarrios({
        departamento: DEFAULT_DEPARTAMENTO,
        municipio,
      });
      if (seq !== barriosSeq) return;
      const customList = barrios || [];
      if (customList.length === 0 && state.barriosConfig.length === 0) return;
      state.barriosConfig = customList;
      const currentVal = preserveValue || getBarrioValue();
      const { allNames } = buildBarrioGroups(municipio);
      const matchesList = !currentVal || allNames.includes(currentVal);
      setBarrioMode(matchesList, currentVal);
    } catch {
      if (seq !== barriosSeq) return;
      state.barriosConfig = [];
    }
  }

  // ==========================================================================
  // Validación del formulario
  // ==========================================================================
  function clearFormErrors() {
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
      const errEl = document.getElementById(`err-${id}`);
      if (errEl) errEl.textContent = '';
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

  function showFieldErrors(errors = {}) {
    const controlMap = {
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
      const inputEl = controlMap[field];
      if (inputEl) {
        inputEl.classList.add('is-invalid');
        const focusTarget = field === 'edad' ? els.fechaNacimiento : inputEl;
        if (!firstInvalid && focusTarget && !focusTarget.disabled) firstInvalid = focusTarget;
      }
    });

    if (firstInvalid) firstInvalid.focus();
  }

  function collectAndValidateForm() {
    const fechaNacimiento = els.fechaNacimiento.value.trim();
    const errors = {};

    let edadVal = '';
    if (fechaNacimiento) {
      if (!api.isValidBirthDate(fechaNacimiento)) {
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
    } else {
      edadVal = getEdadValue();
      if (edadVal === '') {
        errors.fecha_nacimiento = 'Seleccione la fecha de nacimiento para calcular la edad.';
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

    if (!payload.tipo_documento) errors.tipo_documento = 'Seleccione el tipo de documento.';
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
    if (!['Niño', 'Niña'].includes(payload.sexo)) errors.sexo = 'Seleccione si es Niño o Niña.';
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

  function resetForm(exitEditMode = true) {
    clearFormErrors();
    els.ninoForm.reset();
    setEdadDisplay('');
    els.departamento.value = DEFAULT_DEPARTAMENTO;
    populateMunicipios(DEFAULT_DEPARTAMENTO);
    if (exitEditMode) {
      state.editingId = null;
      els.editingId.value = '';
      els.editBanner.classList.add('hidden');
      els.btnSubmitLabel.textContent = 'Guardar cambios';
      els.btnSubmitNino.classList.remove('is-edit-mode');
      els.registroSection.classList.add('hidden');
      return;
    }
    refreshApplicableBarrios('');
  }

  async function enterEditMode(record) {
    clearFormErrors();
    state.editingId = record.id;
    els.editingId.value = record.id;

    els.tipoDocumento.value = record.tipo_documento || '';
    els.numeroDocumento.value = record.numero_documento || '';
    els.nombreNino.value = record.nombre_nino;
    els.fechaNacimiento.value = record.fecha_nacimiento || '';
    if (record.fecha_nacimiento) {
      syncAgeFromBirthDate();
      if (getEdadValue() === '') setEdadDisplay(record.edad);
    } else {
      setEdadDisplay(record.edad);
    }
    els.sexo.value = record.sexo;
    els.departamento.value = DEFAULT_DEPARTAMENTO;
    populateMunicipios(DEFAULT_DEPARTAMENTO, record.municipio);

    els.editBannerLabel.textContent = `Editando registro de ${record.nombre_nino}`;
    els.editBanner.classList.remove('hidden');
    els.btnSubmitLabel.textContent = 'Guardar cambios';
    els.btnSubmitNino.classList.add('is-edit-mode');
    els.registroSection.classList.remove('hidden');

    els.registroSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    await refreshApplicableBarrios(record.barrio_vereda);
    const { allNames } = buildBarrioGroups(els.municipio.value.trim());
    if (state.useBarrioDropdown && allNames.includes(record.barrio_vereda)) {
      els.barrioSelect.value = record.barrio_vereda;
    } else if (record.barrio_vereda) {
      setBarrioMode(false, record.barrio_vereda);
    }

    els.nombreAcudiente.value = record.nombre_acudiente;
    els.telefono.value = record.telefono;
    els.observaciones.value = record.observaciones || '';

    els.nombreNino.focus();
  }

  // ==========================================================================
  // Renderizado de 5 Estadísticas, Avance de Entrega, Filtros, Tabla y Paginación
  // ==========================================================================
  function renderStats(stats) {
    const s = stats || {
      total: 0,
      de0a5: 0,
      de6a12: 0,
      pendientes: 0,
      entregados: 0,
      porcentajeEntregados: 0,
    };
    state.stats = s;

    const total = Number(s.total) || 0;
    const de0a5 = Number(s.de0a5) || 0;
    const de6a12 = Number(s.de6a12) || 0;
    const pendientes = Number(s.pendientes) || 0;
    const entregados = Number(s.entregados) || 0;
    const pctEntregados = total > 0 ? Math.round((entregados / total) * 100) : 0;

    els.statTotal.textContent = String(total);
    els.stat0a5.textContent = String(de0a5);
    els.stat6a12.textContent = String(de6a12);
    els.statPendientes.textContent = String(pendientes);
    els.statEntregados.textContent = String(entregados);

    // Barra de avance de entrega
    els.progressPercentage.textContent = `${pctEntregados}%`;
    els.progressBarFill.style.width = `${pctEntregados}%`;
    els.progressTrack.setAttribute('aria-valuenow', String(pctEntregados));
    els.progressSummary.textContent =
      `${entregados} de ${total} ${total === 1 ? 'regalo entregado' : 'regalos entregados'} · ` +
      `${pendientes} ${pendientes === 1 ? 'pendiente' : 'pendientes'}`;
  }

  function renderFilterOptions(options) {
    state.filterOptions = options || {
      departamentos: [],
      municipios: [],
      municipiosPorDepartamento: {},
      barrios: [],
    };

    const currentDepto = state.filters.departamento;
    const currentMuni = state.filters.municipio;
    const currentBarrio = state.filters.barrio_vereda;

    // Departamentos
    els.filterDepartamento.innerHTML = '<option value="">Departamento: Todos</option>';
    for (const d of state.filterOptions.departamentos || []) {
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = d;
      els.filterDepartamento.appendChild(opt);
    }
    if (currentDepto && (state.filterOptions.departamentos || []).includes(currentDepto)) {
      els.filterDepartamento.value = currentDepto;
    }

    // Municipios (dependientes del departamento seleccionado si existe)
    const munisList =
      currentDepto && state.filterOptions.municipiosPorDepartamento?.[currentDepto]
        ? state.filterOptions.municipiosPorDepartamento[currentDepto]
        : state.filterOptions.municipios || [];

    els.filterMunicipio.innerHTML = '<option value="">Municipio: Todos</option>';
    for (const m of munisList) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      els.filterMunicipio.appendChild(opt);
    }
    if (currentMuni && munisList.includes(currentMuni)) {
      els.filterMunicipio.value = currentMuni;
    } else if (currentMuni) {
      state.filters.municipio = '';
    }

    // Barrios / veredas
    els.filterUbicacion.innerHTML = '<option value="">Barrio / Vereda: Todos</option>';
    for (const b of state.filterOptions.barrios || []) {
      const opt = document.createElement('option');
      opt.value = b;
      opt.textContent = b;
      els.filterUbicacion.appendChild(opt);
    }
    if (currentBarrio && (state.filterOptions.barrios || []).includes(currentBarrio)) {
      els.filterUbicacion.value = currentBarrio;
    }
  }

  function hasActiveFilters() {
    return Boolean(
      state.filters.search.trim() ||
        state.filters.edad ||
        state.filters.sexo ||
        state.filters.departamento ||
        state.filters.municipio ||
        state.filters.barrio_vereda ||
        state.filters.estado_entrega ||
        (state.filters.sort && state.filters.sort !== 'recientes')
    );
  }

  function syncClearFiltersButton() {
    if (hasActiveFilters()) {
      els.btnClearFilters.classList.remove('hidden');
    } else {
      els.btnClearFilters.classList.add('hidden');
    }
  }

  function renderPagination() {
    const { page, pageSize, totalItems, totalPages } = state.pagination;
    if (totalItems === 0) {
      els.paginationBar.classList.add('hidden');
      return;
    }

    els.paginationBar.classList.remove('hidden');
    const start = (page - 1) * pageSize + 1;
    const end = Math.min(totalItems, page * pageSize);
    els.paginationInfo.textContent = `Mostrando ${start}–${end} de ${totalItems} ${
      totalItems === 1 ? 'registro' : 'registros'
    }`;
    els.paginationPages.textContent = `Página ${page} de ${totalPages}`;
    els.btnPagePrev.disabled = page <= 1;
    els.btnPageNext.disabled = page >= totalPages;
  }

  function renderTable(rows) {
    state.registros = rows || [];
    els.ninosTbody.innerHTML = '';

    const filtersOn = hasActiveFilters();
    const { page, pageSize, totalItems } = state.pagination;

    if (els.listadoCounter) {
      if (state.stats.total === 0) {
        els.listadoCounter.textContent = '0 niños registrados todavía';
      } else if (filtersOn) {
        els.listadoCounter.textContent = `Mostrando ${totalItems} de ${state.stats.total} niños registrados (con filtros activos)`;
      } else {
        els.listadoCounter.textContent = `${state.stats.total} ${
          state.stats.total === 1 ? 'niño registrado' : 'niños registrados'
        }`;
      }
    }

    if (state.registros.length === 0) {
      els.ninosTable.classList.add('hidden');
      els.emptyState.classList.remove('hidden');

      if (filtersOn && state.stats.total > 0) {
        els.emptyTitle.textContent = 'No se encontraron coincidencias';
        els.emptyDesc.textContent =
          'Ningún registro coincide con el buscador o los filtros seleccionados. Pruebe limpiar los filtros.';
        els.btnEmptyResetFilters.classList.remove('hidden');
      } else {
        els.emptyTitle.textContent = 'Aún no hay niños registrados';
        els.emptyDesc.textContent = 'Los registros guardados en Google Sheets aparecerán aquí.';
        els.btnEmptyResetFilters.classList.add('hidden');
      }
      renderPagination();
      updatePrintMetadata();
      return;
    }

    els.ninosTable.classList.remove('hidden');
    els.emptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    const rowOffset = (page - 1) * pageSize;

    state.registros.forEach((nino, index) => {
      const tr = document.createElement('tr');
      const isDelivered = nino.estado_entrega === 'Entregado';

      // 1. N.°
      const tdNum = document.createElement('td');
      tdNum.className = 'col-num';
      tdNum.setAttribute('data-label', 'N.°');
      tdNum.textContent = String(rowOffset + index + 1);

      // 2. Documento (parcialmente oculto en listado)
      const tdDoc = document.createElement('td');
      tdDoc.className = 'doc-cell';
      tdDoc.setAttribute('data-label', 'Documento');
      const docWrap = document.createElement('span');
      docWrap.className = 'cell-value doc-value';
      if (nino.tipo_documento) {
        const typeBadge = document.createElement('span');
        typeBadge.className = 'doc-type-badge';
        typeBadge.textContent = nino.tipo_documento;
        docWrap.appendChild(typeBadge);
      }
      docWrap.appendChild(document.createTextNode(maskDocument(nino.numero_documento)));
      tdDoc.appendChild(docWrap);

      // 3. Nombre del niño (+ observaciones si existen)
      const tdNombre = document.createElement('td');
      tdNombre.setAttribute('data-label', 'Nombre del niño');
      const nombreWrap = document.createElement('div');
      nombreWrap.className = 'cell-value';
      const nameDiv = document.createElement('div');
      nameDiv.className = 'child-name-cell';
      nameDiv.textContent = state.privacyMode ? maskName(nino.nombre_nino) : nino.nombre_nino;
      nombreWrap.appendChild(nameDiv);
      if (nino.observaciones) {
        const obsSpan = document.createElement('span');
        obsSpan.className = 'child-note';
        obsSpan.textContent = `Nota: ${nino.observaciones}`;
        nombreWrap.appendChild(obsSpan);
      }
      tdNombre.appendChild(nombreWrap);

      // 4. Edad
      const tdEdad = document.createElement('td');
      tdEdad.className = 'col-edad';
      tdEdad.setAttribute('data-label', 'Edad');
      tdEdad.textContent = formatEdad(nino.edad);

      // 5. Sexo
      const tdSexo = document.createElement('td');
      tdSexo.className = 'col-sexo';
      tdSexo.setAttribute('data-label', 'Sexo');
      const badge = document.createElement('span');
      const isBoy = nino.sexo === 'Niño' || nino.sexo === 'Masculino';
      badge.className = `badge-sexo ${isBoy ? 'badge-masculino' : 'badge-femenino'}`;
      badge.textContent = nino.sexo;
      tdSexo.appendChild(badge);

      // 6. Ubicación
      const tdUbicacion = document.createElement('td');
      tdUbicacion.setAttribute('data-label', 'Ubicación');
      const ubiWrap = document.createElement('div');
      ubiWrap.className = 'cell-value';
      const barrioDiv = document.createElement('div');
      barrioDiv.className = 'location-primary';
      barrioDiv.textContent = nino.barrio_vereda;
      const muniSub = document.createElement('span');
      muniSub.className = 'location-sub';
      muniSub.textContent = `${nino.municipio}, ${nino.departamento}`;
      ubiWrap.append(barrioDiv, muniSub);
      tdUbicacion.appendChild(ubiWrap);

      // 7. Acudiente / Teléfono
      const tdAcudiente = document.createElement('td');
      tdAcudiente.setAttribute('data-label', 'Acudiente / Tel.');
      const acuWrap = document.createElement('div');
      acuWrap.className = 'cell-value';
      const acuName = document.createElement('div');
      acuName.className = 'guardian-name';
      acuName.textContent = state.privacyMode
        ? maskName(nino.nombre_acudiente)
        : nino.nombre_acudiente;
      const acuPhone = document.createElement('span');
      acuPhone.className = 'guardian-phone';
      acuPhone.textContent = state.privacyMode ? maskPhone(nino.telefono) : nino.telefono;
      acuWrap.append(acuName, acuPhone);
      tdAcudiente.appendChild(acuWrap);

      // 8. Estado de entrega (+ fecha y responsable si entregado)
      const tdEntrega = document.createElement('td');
      tdEntrega.className = 'col-entrega';
      tdEntrega.setAttribute('data-label', 'Entrega');
      const entWrap = document.createElement('div');
      entWrap.className = 'cell-value';
      const statusBtn = document.createElement('button');
      statusBtn.type = 'button';
      statusBtn.className = `badge-entrega ${isDelivered ? 'badge-entregado' : 'badge-pendiente'}`;
      statusBtn.textContent = isDelivered ? '✓ Entregado' : '⏳ Pendiente';
      statusBtn.title = isDelivered
        ? 'Regalo entregado — clic para ver o confirmar cambio'
        : 'Clic para marcar regalo como entregado';
      statusBtn.addEventListener('click', () => openEntregaModal(nino));
      entWrap.appendChild(statusBtn);

      if (isDelivered && nino.fecha_entrega) {
        const entMeta = document.createElement('span');
        entMeta.className = 'entrega-meta';
        entMeta.textContent = formatShortDate(nino.fecha_entrega);
        entWrap.appendChild(entMeta);
      }
      tdEntrega.appendChild(entWrap);

      // 9. Acciones (Ver, Entregar, Editar, Eliminar)
      const tdActions = document.createElement('td');
      tdActions.className = 'col-actions no-print';
      tdActions.setAttribute('data-label', 'Acciones');
      const actionWrap = document.createElement('div');
      actionWrap.className = 'row-actions';

      const btnDetail = document.createElement('button');
      btnDetail.type = 'button';
      btnDetail.className = 'btn-row btn-row-view';
      btnDetail.textContent = 'Ver';
      btnDetail.setAttribute('aria-label', `Ver detalle de ${nino.nombre_nino}`);
      btnDetail.addEventListener('click', () => openDetailModal(nino));

      const btnDeliver = document.createElement('button');
      btnDeliver.type = 'button';
      btnDeliver.className = `btn-row ${isDelivered ? 'btn-row-delivered' : 'btn-row-deliver'}`;
      btnDeliver.textContent = isDelivered ? 'Entrega ✓' : 'Entregar';
      btnDeliver.setAttribute('aria-label', `Controlar entrega de ${nino.nombre_nino}`);
      btnDeliver.addEventListener('click', () => openEntregaModal(nino));

      const btnEdit = document.createElement('button');
      btnEdit.type = 'button';
      btnEdit.className = 'btn-row btn-row-edit';
      btnEdit.textContent = 'Editar';
      btnEdit.setAttribute('aria-label', `Editar registro de ${nino.nombre_nino}`);
      btnEdit.addEventListener('click', () => enterEditMode(nino));

      const btnDelete = document.createElement('button');
      btnDelete.type = 'button';
      btnDelete.className = 'btn-row btn-row-delete';
      btnDelete.textContent = 'Eliminar';
      btnDelete.setAttribute('aria-label', `Eliminar registro de ${nino.nombre_nino}`);
      btnDelete.addEventListener('click', () => openDeleteModal(nino));

      actionWrap.append(btnDetail, btnDeliver, btnEdit, btnDelete);
      tdActions.appendChild(actionWrap);

      // 10. Firma (solo impresión)
      const tdPrint = document.createElement('td');
      tdPrint.className = 'print-only-col';
      tdPrint.textContent = isDelivered ? 'Entregado' : '';

      tr.append(
        tdNum,
        tdDoc,
        tdNombre,
        tdEdad,
        tdSexo,
        tdUbicacion,
        tdAcudiente,
        tdEntrega,
        tdActions,
        tdPrint
      );
      frag.appendChild(tr);
    });

    els.ninosTbody.appendChild(frag);
    renderPagination();
    updatePrintMetadata();
  }

  function updatePrintMetadata() {
    const nowText = formatDate(new Date().toISOString());
    els.printMeta.textContent =
      `Fecha de impresión: ${nowText}   |   Mostrados en página: ${state.registros.length}   |   ` +
      `Total: ${state.stats.total} (0-5 años: ${state.stats.de0a5} · 6-12 años: ${state.stats.de6a12} · ` +
      `Entregados: ${state.stats.entregados} · Pendientes: ${state.stats.pendientes})`;
  }

  // ==========================================================================
  // Carga de datos y actualización silenciosa en vivo desde Google Sheets
  // ==========================================================================
  const LIVE_SYNC_INTERVAL_MS = 10000;
  let liveSyncTimer = null;
  let liveSyncInFlight = false;
  let lastRenderSignature = '';

  function buildRenderSignature(data) {
    const s = data && data.stats ? data.stats : {};
    const p = data && data.pagination ? data.pagination : {};
    const rows = (data && data.registros) || [];
    const rowsKey = rows
      .map((r) =>
        [
          r.id,
          r.numero_documento,
          r.nombre_nino,
          r.edad,
          r.sexo,
          r.municipio,
          r.barrio_vereda,
          r.nombre_acudiente,
          r.telefono,
          r.estado_entrega,
          r.fecha_entrega,
          r.responsable_entrega,
        ].join('|')
      )
      .join('~');
    return `${s.total}|${s.de0a5}|${s.de6a12}|${s.pendientes}|${s.entregados}|${p.page}|${p.pageSize}|${p.totalItems}|${rowsKey}`;
  }

  function stopLiveSync() {
    if (liveSyncTimer) {
      clearInterval(liveSyncTimer);
      liveSyncTimer = null;
    }
  }

  function startLiveSync() {
    stopLiveSync();
    liveSyncTimer = window.setInterval(() => {
      if (!state.session || document.hidden || liveSyncInFlight) return;
      loadRegistros({ silent: true, forceRefresh: true });
    }, LIVE_SYNC_INTERVAL_MS);
  }

  async function loadRegistros({ silent = false, forceRefresh = false } = {}) {
    if (silent && (!state.session || liveSyncInFlight)) return;
    if (silent) liveSyncInFlight = true;

    try {
      const data = await api.listNinos({
        ...state.filters,
        page: state.pagination.page,
        pageSize: state.pagination.pageSize,
        ...(forceRefresh ? { forceRefresh: true } : {}),
      });

      if (silent && !state.session) return;

      const nextSig = buildRenderSignature(data);
      if (silent && nextSig === lastRenderSignature) {
        return;
      }
      lastRenderSignature = nextSig;

      renderStats(data.stats);
      renderFilterOptions(data.filterOptions);
      if (data.pagination) {
        state.pagination = data.pagination;
      } else {
        state.pagination.totalItems = (data.registros || []).length;
        state.pagination.totalPages = 1;
      }
      renderTable(data.registros);
      syncClearFiltersButton();
    } catch (err) {
      if (err.status === 401) {
        stopLiveSync();
        showAuthScreen();
        return;
      }
      if (!silent) {
        showToast(err.message || 'Error al cargar los registros desde Google Sheets.', 'error');
      }
    } finally {
      if (silent) liveSyncInFlight = false;
    }
  }

  // ==========================================================================
  // Modal Detalle Individual
  // ==========================================================================
  function renderDetailBody() {
    const r = state.detailRecord;
    if (!r) return;

    const docDisplay = state.detailShowFullDoc
      ? `${r.tipo_documento} ${r.numero_documento}`
      : `${r.tipo_documento} ${maskDocument(r.numero_documento)}`;

    els.btnDetailToggleDoc.textContent = state.detailShowFullDoc
      ? 'Ocultar documento'
      : 'Mostrar documento completo';

    const items = [
      ['Nombre completo', r.nombre_nino],
      ['Documento', docDisplay],
      ['Edad / Sexo', `${formatEdad(r.edad)} · ${r.sexo}`],
      ['Fecha de nacimiento', r.fecha_nacimiento || 'No registrada'],
      ['Departamento', r.departamento],
      ['Municipio', r.municipio],
      ['Barrio / Vereda', r.barrio_vereda],
      ['Acudiente', r.nombre_acudiente],
      ['Teléfono', r.telefono],
      ['Observaciones', r.observaciones || 'Sin observaciones'],
      ['Fecha de registro', formatDate(r.fecha_registro)],
      ['Estado de entrega', r.estado_entrega === 'Entregado' ? '✅ Entregado' : '⏳ Pendiente'],
      ['Fecha de entrega', r.fecha_entrega ? formatDate(r.fecha_entrega) : 'Aún pendiente'],
      ['Responsable entrega', r.responsable_entrega || '—'],
    ];

    els.detailModalTitle.textContent = r.nombre_nino;
    els.detailModalSubtitle.textContent = `ID: ${r.id}`;
    els.detailModalBody.innerHTML = '';

    for (const [label, value] of items) {
      const box = document.createElement('div');
      box.className = 'detail-item';
      const dt = document.createElement('span');
      dt.className = 'detail-label';
      dt.textContent = label;
      const dd = document.createElement('span');
      dd.className = 'detail-value';
      dd.textContent = value;
      box.append(dt, dd);
      els.detailModalBody.appendChild(box);
    }
  }

  function openDetailModal(record) {
    state.detailRecord = record;
    state.detailShowFullDoc = false;
    renderDetailBody();
    els.detailModal.classList.remove('hidden');
  }

  function closeDetailModal() {
    state.detailRecord = null;
    els.detailModal.classList.add('hidden');
  }

  // ==========================================================================
  // Modal Control de Entrega de Regalos (con protección anti doble entrega)
  // ==========================================================================
  function syncEntregaModalFields() {
    const isMarkingDelivered = els.entregaEstado.value === 'Entregado';
    if (isMarkingDelivered) {
      els.entregaResponsableGroup.classList.remove('hidden');
      els.btnEntregaConfirm.textContent =
        state.entregaRecord && state.entregaRecord.estado_entrega === 'Entregado'
          ? 'Actualizar entrega'
          : 'Confirmar entrega';
      els.btnEntregaConfirm.className = 'btn btn-green';
    } else {
      els.entregaResponsableGroup.classList.add('hidden');
      els.btnEntregaConfirm.textContent = 'Revertir a Pendiente';
      els.btnEntregaConfirm.className = 'btn btn-gold';
    }
  }

  function openEntregaModal(record) {
    state.entregaRecord = record;
    els.entregaError.classList.add('hidden');
    els.entregaError.textContent = '';
    els.errEntregaResponsable.textContent = '';
    els.entregaConfirmChange.checked = false;

    const alreadyDelivered = record.estado_entrega === 'Entregado';
    els.entregaSummaryBox.innerHTML = '';
    const line1 = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = record.nombre_nino;
    line1.appendChild(strong);
    const line2 = document.createElement('div');
    line2.textContent = `${record.tipo_documento} ${maskDocument(record.numero_documento)} · ${formatEdad(
      record.edad
    )} · ${record.barrio_vereda} (${record.municipio})`;
    els.entregaSummaryBox.append(line1, line2);

    if (alreadyDelivered) {
      els.entregaModalTitle.textContent = 'Regalo ya entregado';
      els.entregaModalDesc.textContent =
        'Para evitar marcar dos veces la entrega por error, confirme explícitamente si desea cambiar este estado.';
      els.entregaAlreadyWarning.textContent =
        `⚠️ Ya fue marcado como Entregado el ${formatDate(record.fecha_entrega)} ` +
        `(Responsable: ${record.responsable_entrega || 'No indicado'}).`;
      els.entregaAlreadyWarning.classList.remove('hidden');
      els.entregaConfirmWrapper.classList.remove('hidden');
      els.entregaEstado.value = 'Pendiente';
      els.entregaResponsable.value = record.responsable_entrega || (state.session?.user || '');
    } else {
      els.entregaModalTitle.textContent = 'Registrar entrega de regalo';
      els.entregaModalDesc.textContent =
        'Al confirmar, se guardará automáticamente la fecha y hora exacta en Google Sheets.';
      els.entregaAlreadyWarning.classList.add('hidden');
      els.entregaConfirmWrapper.classList.add('hidden');
      els.entregaEstado.value = 'Entregado';
      els.entregaResponsable.value = state.session?.user || '';
    }

    syncEntregaModalFields();
    els.entregaModal.classList.remove('hidden');
    if (els.entregaEstado.value === 'Entregado') {
      els.entregaResponsable.focus();
    }
  }

  function closeEntregaModal() {
    state.entregaRecord = null;
    els.entregaModal.classList.add('hidden');
  }

  // ==========================================================================
  // Modal Eliminar con confirmación
  // ==========================================================================
  function openDeleteModal(record) {
    state.deletingRecord = record;
    els.deleteSummary.innerHTML = '';

    const line1 = document.createElement('div');
    const strongName = document.createElement('strong');
    strongName.textContent = record.nombre_nino;
    line1.appendChild(strongName);

    const line2 = document.createElement('div');
    line2.textContent = `${record.tipo_documento} ${maskDocument(record.numero_documento)} · ${formatEdad(
      record.edad
    )} · ${record.sexo} · ${record.barrio_vereda} (${record.municipio})`;

    const line3 = document.createElement('div');
    line3.textContent = `Acudiente: ${record.nombre_acudiente} · Tel: ${record.telefono}`;

    els.deleteSummary.append(line1, line2, line3);
    els.deleteModal.classList.remove('hidden');
    els.btnDeleteCancel.focus();
  }

  function closeDeleteModal() {
    state.deletingRecord = null;
    els.deleteModal.classList.add('hidden');
  }

  // ==========================================================================
  // Modal Configurar Barrios / Corregimientos / Veredas
  // ==========================================================================
  async function openBarriosModal() {
    els.barriosModalError.classList.add('hidden');
    els.barrioNewNombre.value = '';

    const depto = DEFAULT_DEPARTAMENTO;
    const muni = els.municipio.value;
    if (depto && muni) {
      els.barrioScopeCurrent.disabled = false;
      els.barrioScopeCurrent.checked = true;
      els.barrioScopeLabel.textContent = `Asociar específicamente a ${muni}, ${depto}`;
    } else if (depto) {
      els.barrioScopeCurrent.disabled = false;
      els.barrioScopeCurrent.checked = true;
      els.barrioScopeLabel.textContent = `Asociar al departamento de ${depto}`;
    } else {
      els.barrioScopeCurrent.checked = false;
      els.barrioScopeCurrent.disabled = true;
      els.barrioScopeLabel.textContent = 'Disponible para todos los municipios (sin ubicación seleccionada)';
    }

    els.barriosModal.classList.remove('hidden');
    await renderAllBarriosModalList();
    els.barrioNewNombre.focus();
  }

  function closeBarriosModal() {
    els.barriosModal.classList.add('hidden');
  }

  async function renderAllBarriosModalList() {
    try {
      const { barrios } = await api.listBarrios();
      els.barriosConfigList.innerHTML = '';

      if (!barrios || barrios.length === 0) {
        els.barriosConfigEmpty.classList.remove('hidden');
        return;
      }

      els.barriosConfigEmpty.classList.add('hidden');
      for (const b of barrios) {
        const li = document.createElement('li');
        li.className = 'barrio-item';

        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = b.nombre;
        const meta = document.createElement('span');
        meta.className = 'barrio-item-meta';
        meta.textContent = b.municipio
          ? `${b.municipio}, ${b.departamento}`
          : b.departamento
          ? `Todo ${b.departamento}`
          : 'General (todas las ubicaciones)';
        info.append(title, meta);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-row btn-row-delete';
        delBtn.textContent = 'Quitar';
        delBtn.addEventListener('click', async () => {
          try {
            await api.deleteBarrio(b.id);
            showToast(`"${b.nombre}" eliminado de la lista.`, 'info');
            await renderAllBarriosModalList();
            await refreshApplicableBarrios();
          } catch (err) {
            showToast(err.message || 'No se pudo eliminar la opción.', 'error');
          }
        });

        li.append(info, delBtn);
        els.barriosConfigList.appendChild(li);
      }
    } catch (err) {
      els.barriosModalError.textContent = err.message || 'No se pudo cargar la lista configurable.';
      els.barriosModalError.classList.remove('hidden');
    }
  }

  // ==========================================================================
  // Vistas Auth / App
  // ==========================================================================
  function showAuthScreen() {
    stopLiveSync();
    lastRenderSignature = '';
    state.session = null;
    els.appView.classList.add('hidden');
    if (els.adminTopbar) els.adminTopbar.classList.add('hidden');
    els.btnLogout.classList.add('hidden');
    if (els.btnTogglePrivacy) els.btnTogglePrivacy.classList.add('hidden');
    els.authView.classList.remove('hidden');
    if (els.dbProviderText) els.dbProviderText.textContent = 'Acceso privado';
    els.loginError.classList.add('hidden');
    els.loginUsuario.focus();
  }

  async function showAppScreen(sessionData) {
    state.session = sessionData;
    els.authView.classList.add('hidden');
    els.appView.classList.remove('hidden');
    if (els.adminTopbar) els.adminTopbar.classList.remove('hidden');
    els.btnLogout.classList.remove('hidden');
    if (els.btnTogglePrivacy) els.btnTogglePrivacy.classList.remove('hidden');

    if (els.dbProviderText) {
      const providerLabel =
        sessionData.provider === 'google-sheets'
          ? 'Google Sheets (REGISTRO_NAVIDAD)'
          : sessionData.provider === 'supabase'
          ? 'Supabase (ninos_navidad)'
          : 'SQLite local (ninos_navidad)';
      els.dbProviderText.textContent = `Sesión: ${sessionData.user} · ${providerLabel}`;
    }
    els.registroSection.classList.add('hidden');

    await loadRegistros({ forceRefresh: true });
    startLiveSync();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.session) {
      loadRegistros({ silent: true, forceRefresh: true });
    }
  });

  // ==========================================================================
  // Eventos
  // ==========================================================================
  if (els.btnToggleSnow) {
    els.btnToggleSnow.addEventListener('click', () => {
      if (!window.SnowController) return;
      const isRunning = window.SnowController.toggle();
      els.btnToggleSnow.setAttribute('aria-pressed', String(isRunning));
    });
  }

  if (els.btnTogglePrivacy) {
    els.btnTogglePrivacy.addEventListener('click', () => {
      state.privacyMode = !state.privacyMode;
      els.btnTogglePrivacy.setAttribute('aria-pressed', String(state.privacyMode));
      els.btnTogglePrivacy.classList.toggle('is-active-privacy', state.privacyMode);
      if (els.privacyBtnLabel) {
        els.privacyBtnLabel.textContent = state.privacyMode ? 'Privacidad activa' : 'Modo privacidad';
      }
      renderTable(state.registros);
    });
  }

  els.btnTogglePass.addEventListener('click', () => {
    const isPwd = els.loginClave.type === 'password';
    els.loginClave.type = isPwd ? 'text' : 'password';
  });

  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.loginError.classList.add('hidden');

    const usuario = els.loginUsuario.value.trim();
    const clave = els.loginClave.value;
    if (!usuario || !clave) {
      els.loginError.textContent = 'Por favor ingrese su usuario y contraseña.';
      els.loginError.classList.remove('hidden');
      return;
    }

    els.btnLoginSubmit.disabled = true;
    try {
      const session = await api.login(usuario, clave);
      els.loginClave.value = '';
      showToast(session.message || 'Sesión iniciada correctamente.', 'success');
      await showAppScreen(session);
    } catch (err) {
      els.loginError.textContent = err.message || 'No fue posible iniciar sesión.';
      els.loginError.classList.remove('hidden');
    } finally {
      els.btnLoginSubmit.disabled = false;
    }
  });

  els.btnLogout.addEventListener('click', async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    resetForm(true);
    showToast('Sesión cerrada de forma segura.', 'info');
    showAuthScreen();
  });

  // Formulario eventos
  els.municipio.addEventListener('change', () => {
    refreshApplicableBarrios('');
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

  els.btnConfigBarrios.addEventListener('click', openBarriosModal);
  els.btnBarriosClose.addEventListener('click', closeBarriosModal);
  els.barriosModal.addEventListener('click', (e) => {
    if (e.target === els.barriosModal) closeBarriosModal();
  });

  els.barrioAddForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.barriosModalError.classList.add('hidden');
    const nombre = els.barrioNewNombre.value.trim();
    if (nombre.length < 2) {
      els.barriosModalError.textContent = 'Ingrese un nombre válido (mínimo 2 caracteres).';
      els.barriosModalError.classList.remove('hidden');
      return;
    }

    const useCurrentScope = !els.barrioScopeCurrent.disabled && els.barrioScopeCurrent.checked;
    try {
      const res = await api.createBarrio({
        nombre,
        departamento: useCurrentScope ? DEFAULT_DEPARTAMENTO : '',
        municipio: useCurrentScope ? els.municipio.value : '',
      });
      els.barrioNewNombre.value = '';
      await renderAllBarriosModalList();
      await refreshApplicableBarrios(res.barrio.nombre);
      showToast(res.message || 'Opción agregada a la lista.', 'success');
    } catch (err) {
      els.barriosModalError.textContent = err.message || 'No se pudo agregar la opción.';
      els.barriosModalError.classList.remove('hidden');
    }
  });

  els.numeroDocumento.addEventListener('input', () => {
    const clean = els.numeroDocumento.value.replace(/\D+/g, '');
    if (els.numeroDocumento.value !== clean) els.numeroDocumento.value = clean;
  });

  els.telefono.addEventListener('input', () => {
    const clean = els.telefono.value.replace(/\D+/g, '');
    if (els.telefono.value !== clean) els.telefono.value = clean;
  });

  let isSubmitting = false;

  els.ninoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    clearFormErrors();

    const { payload, errors, isValid } = collectAndValidateForm();
    if (!isValid) {
      showFieldErrors(errors);
      els.formAlert.textContent = 'Por favor complete todos los campos obligatorios marcados en rojo.';
      els.formAlert.className = 'inline-alert inline-alert-error';
      return;
    }

    isSubmitting = true;
    els.btnSubmitNino.disabled = true;
    try {
      let res;
      if (state.editingId) {
        res = await api.updateNino(state.editingId, payload);
      } else {
        res = await api.createNino(payload);
        if (window.SnowController && typeof window.SnowController.celebrate === 'function') {
          window.SnowController.celebrate();
        }
      }

      resetForm(true);
      showToast(res.message, 'success');
      state.pagination.page = 1;
      await loadRegistros();
    } catch (err) {
      if (err.status === 401) {
        showAuthScreen();
        return;
      }
      if (err.errors) showFieldErrors(err.errors);
      const msg =
        err && err.message && !String(err.message).includes('Failed to fetch')
          ? err.message
          : 'Error de conexión con Google Sheets. Verifique su internet e intente nuevamente.';
      els.formAlert.textContent = msg;
      els.formAlert.className = 'inline-alert inline-alert-error';
      showToast(msg, 'error');
    } finally {
      isSubmitting = false;
      els.btnSubmitNino.disabled = false;
    }
  });

  els.btnLimpiarForm.addEventListener('click', () => {
    resetForm(true);
    els.listadoSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Edición cancelada.', 'info');
  });

  els.btnCancelEdit.addEventListener('click', () => {
    resetForm(true);
    els.listadoSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('Edición cancelada.', 'info');
  });

  els.btnConsultarRegistrados.addEventListener('click', async () => {
    resetForm(true);
    els.listadoSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (api.invalidateCache) api.invalidateCache();
    await loadRegistros();
  });

  // 5 Tarjetas estadísticas clickeables como filtros rápidos
  els.statCards.forEach((card) => {
    card.addEventListener('click', async () => {
      const action = card.getAttribute('data-stat-action') || 'all';
      state.filters.edad = '';
      state.filters.estado_entrega = '';
      els.filterEdad.value = '';
      els.filterEntrega.value = '';

      if (action.startsWith('edad:')) {
        const val = action.slice(5);
        state.filters.edad = val;
        els.filterEdad.value = val;
      } else if (action.startsWith('entrega:')) {
        const val = action.slice(8);
        state.filters.estado_entrega = val;
        els.filterEntrega.value = val;
      }
      state.pagination.page = 1;
      await loadRegistros();
      els.listadoSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Buscador, filtros, orden y paginación
  let searchDebounce = null;
  els.filterSearch.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.filters.search = els.filterSearch.value;
      state.pagination.page = 1;
      loadRegistros();
    }, 260);
  });

  els.filterEdad.addEventListener('change', () => {
    state.filters.edad = els.filterEdad.value;
    state.pagination.page = 1;
    loadRegistros();
  });

  els.filterSexo.addEventListener('change', () => {
    state.filters.sexo = els.filterSexo.value;
    state.pagination.page = 1;
    loadRegistros();
  });

  els.filterEntrega.addEventListener('change', () => {
    state.filters.estado_entrega = els.filterEntrega.value;
    state.pagination.page = 1;
    loadRegistros();
  });

  els.filterDepartamento.addEventListener('change', () => {
    state.filters.departamento = els.filterDepartamento.value;
    state.filters.municipio = '';
    els.filterMunicipio.value = '';
    renderFilterOptions(state.filterOptions);
    state.pagination.page = 1;
    loadRegistros();
  });

  els.filterMunicipio.addEventListener('change', () => {
    state.filters.municipio = els.filterMunicipio.value;
    state.pagination.page = 1;
    loadRegistros();
  });

  els.filterUbicacion.addEventListener('change', () => {
    state.filters.barrio_vereda = els.filterUbicacion.value;
    state.pagination.page = 1;
    loadRegistros();
  });

  els.filterOrden.addEventListener('change', () => {
    state.filters.sort = els.filterOrden.value;
    state.pagination.page = 1;
    loadRegistros();
  });

  function resetAllFilters() {
    state.filters = {
      search: '',
      edad: '',
      sexo: '',
      departamento: '',
      municipio: '',
      barrio_vereda: '',
      estado_entrega: '',
      sort: 'recientes',
    };
    state.pagination.page = 1;
    els.filterSearch.value = '';
    els.filterEdad.value = '';
    els.filterSexo.value = '';
    els.filterEntrega.value = '';
    els.filterDepartamento.value = '';
    els.filterMunicipio.value = '';
    els.filterUbicacion.value = '';
    els.filterOrden.value = 'recientes';
    loadRegistros();
  }

  els.btnClearFilters.addEventListener('click', resetAllFilters);
  els.btnEmptyResetFilters.addEventListener('click', resetAllFilters);

  els.pageSizeSelect.addEventListener('change', () => {
    state.pagination.pageSize = Number(els.pageSizeSelect.value) || 15;
    state.pagination.page = 1;
    loadRegistros();
  });

  els.btnPagePrev.addEventListener('click', () => {
    if (state.pagination.page > 1) {
      state.pagination.page -= 1;
      loadRegistros();
    }
  });

  els.btnPageNext.addEventListener('click', () => {
    if (state.pagination.page < state.pagination.totalPages) {
      state.pagination.page += 1;
      loadRegistros();
    }
  });

  // Exportar a Excel (respeta todos los filtros aplicados)
  els.btnExportExcel.addEventListener('click', async () => {
    if (state.pagination.totalItems === 0) {
      showToast('No hay registros filtrados para exportar a Excel.', 'info');
      return;
    }
    els.btnExportExcel.disabled = true;
    try {
      await api.exportExcel(state.filters);
      showToast('Descargando listado en Excel (.xlsx)...', 'success');
    } catch (err) {
      if (err.status === 401) {
        showAuthScreen();
        return;
      }
      showToast(err.message || 'No se pudo exportar el archivo Excel.', 'error');
    } finally {
      els.btnExportExcel.disabled = false;
    }
  });

  els.btnPrintList.addEventListener('click', () => {
    if (state.registros.length === 0) {
      showToast('No hay registros en la vista actual para imprimir.', 'info');
      return;
    }
    updatePrintMetadata();
    window.print();
  });

  // Modal detalle eventos
  els.btnDetailClose.addEventListener('click', closeDetailModal);
  els.detailModal.addEventListener('click', (e) => {
    if (e.target === els.detailModal) closeDetailModal();
  });
  els.btnDetailToggleDoc.addEventListener('click', () => {
    state.detailShowFullDoc = !state.detailShowFullDoc;
    renderDetailBody();
  });
  els.btnDetailEntrega.addEventListener('click', () => {
    const rec = state.detailRecord;
    closeDetailModal();
    if (rec) openEntregaModal(rec);
  });
  els.btnDetailEdit.addEventListener('click', () => {
    const rec = state.detailRecord;
    closeDetailModal();
    if (rec) enterEditMode(rec);
  });

  // Modal entrega eventos
  els.entregaEstado.addEventListener('change', syncEntregaModalFields);
  els.btnEntregaClose.addEventListener('click', closeEntregaModal);
  els.btnEntregaCancel.addEventListener('click', closeEntregaModal);
  els.entregaModal.addEventListener('click', (e) => {
    if (e.target === els.entregaModal) closeEntregaModal();
  });

  els.entregaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.entregaRecord) return;

    els.entregaError.classList.add('hidden');
    els.errEntregaResponsable.textContent = '';

    const estado_entrega = els.entregaEstado.value;
    const responsable_entrega = els.entregaResponsable.value.trim();
    const wasDelivered = state.entregaRecord.estado_entrega === 'Entregado';
    const confirmar_cambio = Boolean(els.entregaConfirmChange.checked);

    if (wasDelivered && !confirmar_cambio) {
      els.entregaError.textContent =
        'Debe marcar la casilla de confirmación antes de modificar o revertir una entrega ya registrada.';
      els.entregaError.classList.remove('hidden');
      return;
    }

    if (estado_entrega === 'Entregado' && responsable_entrega.length < 2) {
      els.errEntregaResponsable.textContent = 'Ingrese el nombre del responsable de la entrega.';
      els.entregaResponsable.focus();
      return;
    }

    els.btnEntregaConfirm.disabled = true;
    try {
      const res = await api.updateEntrega(state.entregaRecord.id, {
        estado_entrega,
        responsable_entrega,
        confirmar_cambio,
      });
      closeEntregaModal();
      showToast(res.message, 'success');
      await loadRegistros();
    } catch (err) {
      if (err.status === 401) {
        closeEntregaModal();
        showAuthScreen();
        return;
      }
      els.entregaError.textContent = err.message || 'No se pudo actualizar la entrega.';
      els.entregaError.classList.remove('hidden');
    } finally {
      els.btnEntregaConfirm.disabled = false;
    }
  });

  // Modal eliminar eventos
  els.btnDeleteCancel.addEventListener('click', closeDeleteModal);
  els.deleteModal.addEventListener('click', (e) => {
    if (e.target === els.deleteModal) closeDeleteModal();
  });

  els.btnDeleteConfirm.addEventListener('click', async () => {
    if (!state.deletingRecord) return;
    const targetId = state.deletingRecord.id;
    els.btnDeleteConfirm.disabled = true;
    try {
      const res = await api.deleteNino(targetId);
      if (state.editingId === targetId) resetForm(true);
      closeDeleteModal();
      showToast(res.message, 'info');
      await loadRegistros();
    } catch (err) {
      if (err.status === 401) {
        closeDeleteModal();
        showAuthScreen();
        return;
      }
      showToast(err.message || 'No se pudo eliminar el registro.', 'error');
    } finally {
      els.btnDeleteConfirm.disabled = false;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.detailModal.classList.contains('hidden')) closeDetailModal();
      if (!els.entregaModal.classList.contains('hidden')) closeEntregaModal();
      if (!els.deleteModal.classList.contains('hidden')) closeDeleteModal();
      if (!els.barriosModal.classList.contains('hidden')) closeBarriosModal();
    }
  });

  // ==========================================================================
  // Inicialización rápida (sin bloquear el formulario de acceso por Apps Script)
  // ==========================================================================
  async function init() {
    populateAgeSelects();

    // Cargar municipios y catálogo de barrios/veredas de Córdoba en segundo plano
    const ubicacionesPromise = Promise.all([
      api.getUbicaciones(),
      api.getCordobaBarrios ? api.getCordobaBarrios() : Promise.resolve({}),
    ])
      .then(([{ ubicaciones }, barriosCatalog]) => {
        state.ubicaciones = ubicaciones || [];
        state.barriosCatalog = barriosCatalog || {};
        populateDepartamentos();
      })
      .catch(() => {
        // Reintento silencioso si falla la carga inicial
      });

    // En modo Apps Script sin token guardado, mostrar Acceso Autorizado al instante (0 ms)
    if (api.getMode && api.getMode() === 'apps-script' && api.hasStoredSession && !api.hasStoredSession()) {
      showAuthScreen();
      await ubicacionesPromise;
      return;
    }

    try {
      const session = await api.getSession();
      if (session && session.authenticated) {
        await ubicacionesPromise;
        await showAppScreen(session);
      } else {
        showAuthScreen();
        await ubicacionesPromise;
      }
    } catch {
      showAuthScreen();
      await ubicacionesPromise;
    }
  }

  init();
})();
