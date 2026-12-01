(function () {
  const api = window.NavidadAPI;

  // Estado central de la aplicación
  const state = {
    authenticated: false,
    user: null,
    provider: 'sqlite',
    ubicaciones: [], // [{ departamento, municipios }]
    barriosConfig: [], // Barrios configurados aplicables al depto/muni actual
    allBarriosConfig: [], // Todos los barrios configurados para el modal
    useBarrioDropdown: false,
    registros: [],
    stats: { total: 0, de0a5: 0, de6a11: 0, de12a17: 0 },
    filterOptions: { departamentos: [], municipios: [], barrios: [] },
    filters: {
      search: '',
      edad: '',
      sexo: '',
      departamento: '',
      barrio_vereda: '',
    },
    editingId: null,
    pendingDeleteRecord: null,
    privacyMode: false,
  };

  // Referencias al DOM
  const els = {
    authView: document.getElementById('auth-view'),
    appView: document.getElementById('app-view'),
    dbProviderText: document.getElementById('db-provider-text'),
    btnToggleSnow: document.getElementById('btn-toggle-snow'),
    btnTogglePrivacy: document.getElementById('btn-toggle-privacy'),
    privacyBtnLabel: document.getElementById('privacy-btn-label'),
    btnLogout: document.getElementById('btn-logout'),

    // Login
    loginForm: document.getElementById('login-form'),
    loginUsuario: document.getElementById('login-usuario'),
    loginClave: document.getElementById('login-clave'),
    btnTogglePass: document.getElementById('btn-toggle-pass'),
    loginError: document.getElementById('login-error'),
    btnLoginSubmit: document.getElementById('btn-login-submit'),
    devCredentialsHint: document.getElementById('dev-credentials-hint'),

    // Estadísticas
    statTotal: document.getElementById('stat-total'),
    statTotalMeta: document.getElementById('stat-total-meta'),
    stat0a5: document.getElementById('stat-0-5'),
    stat0a5Meta: document.getElementById('stat-0-5-meta'),
    stat6a11: document.getElementById('stat-6-11'),
    stat6a11Meta: document.getElementById('stat-6-11-meta'),
    statCards: document.querySelectorAll('.stat-card'),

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

    // Listado y filtros
    listadoSection: document.getElementById('listado-section'),
    listadoCounter: document.getElementById('listado-counter'),
    btnExportExcel: document.getElementById('btn-export-excel'),
    btnPrintList: document.getElementById('btn-print-list'),
    filterSearch: document.getElementById('filter-search'),
    filterEdad: document.getElementById('filter-edad'),
    filterEdadExact: document.getElementById('filter-edad-exact'),
    filterSexo: document.getElementById('filter-sexo'),
    filterDepartamento: document.getElementById('filter-departamento'),
    filterUbicacion: document.getElementById('filter-ubicacion'),
    btnClearFilters: document.getElementById('btn-clear-filters'),
    ninosTbody: document.getElementById('ninos-tbody'),
    ninosTable: document.getElementById('ninos-table'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptyDesc: document.getElementById('empty-desc'),
    btnEmptyResetFilters: document.getElementById('btn-empty-reset-filters'),
    printMeta: document.getElementById('print-meta'),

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
    }, 3600);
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
    // Formulario y filtro: 0 hasta 12 años
    els.edad.innerHTML = '<option value="">Seleccione la edad...</option>';
    els.filterEdadExact.innerHTML = '';

    for (let age = 0; age <= MAX_EDAD; age += 1) {
      const label = formatEdad(age);
      const optForm = document.createElement('option');
      optForm.value = String(age);
      optForm.textContent = label;
      els.edad.appendChild(optForm);

      const optFilter = document.createElement('option');
      optFilter.value = String(age);
      optFilter.textContent = label;
      els.filterEdadExact.appendChild(optFilter);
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

  function populateMunicipios(departamento, selectedMunicipio = '') {
    els.municipio.innerHTML = '';
    const entry = state.ubicaciones.find((u) => u.departamento === departamento);

    if (!entry) {
      els.municipio.disabled = true;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Primero seleccione un departamento...';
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
    if (state.useBarrioDropdown) {
      return els.barrioSelect.value.trim();
    }
    return els.barrioInput.value.trim();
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

      renderBarrioDropdownOptions(valueToSet);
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

  function renderBarrioDropdownOptions(selectedValue = '') {
    els.barrioSelect.innerHTML = '<option value="">Seleccione barrio, corregimiento o vereda...</option>';

    const names = state.barriosConfig.map((b) => b.nombre);
    for (const nombre of names) {
      const opt = document.createElement('option');
      opt.value = nombre;
      opt.textContent = nombre;
      els.barrioSelect.appendChild(opt);
    }

    const customOpt = document.createElement('option');
    customOpt.value = '__OTRO__';
    customOpt.textContent = '✏️ Otro (escribir manualmente)...';
    els.barrioSelect.appendChild(customOpt);

    if (selectedValue && names.includes(selectedValue)) {
      els.barrioSelect.value = selectedValue;
    } else if (selectedValue) {
      // Si el valor editado no está en la lista predeterminada, cambiar a modo texto
      setBarrioMode(false, selectedValue);
    }
  }

  async function refreshApplicableBarrios(preserveValue = '') {
    try {
      const { barrios } = await api.listBarrios({
        departamento: els.departamento.value,
        municipio: els.municipio.value,
      });
      state.barriosConfig = barrios || [];

      if (state.barriosConfig.length > 0) {
        const currentVal = preserveValue || getBarrioValue();
        const matchesList =
          !currentVal || state.barriosConfig.some((b) => b.nombre === currentVal);
        setBarrioMode(matchesList, currentVal);
      } else {
        setBarrioMode(false, preserveValue || els.barrioInput.value);
      }
    } catch (err) {
      console.error('Error cargando barrios configurables:', err);
    }
  }

  // ==========================================================================
  // Validación del formulario
  // ==========================================================================
  function clearFormErrors() {
    const fieldIds = [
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
    ];
    fieldIds.forEach((id) => {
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
        if (!firstInvalid) firstInvalid = inputEl;
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();
    }
  }

  function collectAndValidateForm() {
    const fechaNacimiento = els.fechaNacimiento.value.trim();
    const edadVal = els.edad.value === '' ? '' : Number(els.edad.value);

    const errors = {};
    if (fechaNacimiento && !api.isValidBirthDate(fechaNacimiento)) {
      errors.fecha_nacimiento = 'Ingrese una fecha de nacimiento válida (no futura).';
    }

    const payload = {
      tipo_documento: els.tipoDocumento.value.trim(),
      numero_documento: els.numeroDocumento.value.replace(/\D+/g, ''),
      nombre_nino: els.nombreNino.value.trim(),
      fecha_nacimiento: fechaNacimiento,
      edad: edadVal,
      sexo: els.sexo.value.trim(),
      departamento: els.departamento.value.trim(),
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
    if (payload.nombre_nino.length < 2) {
      errors.nombre_nino = 'Ingrese el nombre completo del niño.';
    }
    if (
      payload.edad === '' ||
      !Number.isInteger(payload.edad) ||
      payload.edad < 0 ||
      payload.edad > MAX_EDAD
    ) {
      errors.edad = 'La edad permitida para el registro es de 0 a 12 años.';
    }
    if (!['Niño', 'Niña'].includes(payload.sexo)) {
      errors.sexo = 'Seleccione si es Niño o Niña.';
    }
    if (!payload.departamento) {
      errors.departamento = 'Seleccione el departamento.';
    }
    if (!payload.municipio) {
      errors.municipio = 'Seleccione el municipio.';
    }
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
    if (state.ubicaciones.some((u) => u.departamento === DEFAULT_DEPARTAMENTO)) {
      els.departamento.value = DEFAULT_DEPARTAMENTO;
      populateMunicipios(DEFAULT_DEPARTAMENTO);
    } else {
      populateMunicipios('');
    }
    if (exitEditMode) {
      state.editingId = null;
      els.editingId.value = '';
      els.editBanner.classList.add('hidden');
      els.btnSubmitLabel.textContent = 'Registrar niño';
      els.btnSubmitNino.classList.remove('is-edit-mode');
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
    els.edad.value = String(record.edad);
    els.sexo.value = record.sexo;
    els.departamento.value = record.departamento;
    populateMunicipios(record.departamento, record.municipio);

    await refreshApplicableBarrios(record.barrio_vereda);
    if (state.useBarrioDropdown && state.barriosConfig.some((b) => b.nombre === record.barrio_vereda)) {
      els.barrioSelect.value = record.barrio_vereda;
    } else {
      setBarrioMode(false, record.barrio_vereda);
    }

    els.nombreAcudiente.value = record.nombre_acudiente;
    els.telefono.value = record.telefono;
    els.observaciones.value = record.observaciones || '';

    els.editBannerLabel.textContent = `Editando registro de ${record.nombre_nino}`;
    els.editBanner.classList.remove('hidden');
    els.btnSubmitLabel.textContent = 'Guardar cambios';
    els.btnSubmitNino.classList.add('is-edit-mode');

    els.registroSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    els.nombreNino.focus();
  }

  // ==========================================================================
  // Renderizado de Estadísticas y Tabla
  // ==========================================================================
  function renderStats(stats) {
    state.stats = stats || { total: 0, de0a5: 0, de6a11: 0, de12: 0 };
    const { total, de0a5, de6a11 } = state.stats;
    const de12 = Number(state.stats.de12 ?? state.stats.de12a17 ?? 0);

    els.statTotal.textContent = String(total);
    els.stat0a5.textContent = String(de0a5);
    els.stat6a11.textContent = String(de6a11);

    const pct0a5 = total > 0 ? Math.round((de0a5 / total) * 100) : 0;
    const pct6a11 = total > 0 ? Math.round((de6a11 / total) * 100) : 0;

    els.statTotalMeta.textContent =
      de12 > 0
        ? `Incluye ${de12} ${de12 === 1 ? 'niño' : 'niños'} de 12 años`
        : 'Listos para su regalo navideño';
    els.stat0a5Meta.textContent = `Primera infancia · ${pct0a5}% del total`;
    els.stat6a11Meta.textContent = `Infancia escolar · ${pct6a11}% del total`;
  }

  function renderFilterOptions(options = {}) {
    state.filterOptions = {
      departamentos: options.departamentos || [],
      municipios: options.municipios || [],
      barrios: options.barrios || [],
    };

    const currentDepto = els.filterDepartamento.value;
    els.filterDepartamento.innerHTML = '<option value="">Departamento: Todos</option>';
    for (const d of state.filterOptions.departamentos) {
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = d;
      els.filterDepartamento.appendChild(opt);
    }
    if (state.filterOptions.departamentos.includes(currentDepto)) {
      els.filterDepartamento.value = currentDepto;
    }

    const currentBarrio = els.filterUbicacion.value;
    els.filterUbicacion.innerHTML = '<option value="">Ubicación: Todas</option>';
    for (const b of state.filterOptions.barrios) {
      const opt = document.createElement('option');
      opt.value = b;
      opt.textContent = b;
      els.filterUbicacion.appendChild(opt);
    }
    if (state.filterOptions.barrios.includes(currentBarrio)) {
      els.filterUbicacion.value = currentBarrio;
    }
  }

  function hasActiveFilters() {
    return Object.values(state.filters).some((v) => String(v || '').trim() !== '');
  }

  function updatePrintMetadata() {
    const nowFormatted = formatDate(new Date().toISOString());
    const { total, de0a5, de6a11 } = state.stats;
    const de12 = Number(state.stats.de12 ?? state.stats.de12a17 ?? 0);
    const activeParts = [];
    if (state.filters.search) activeParts.push(`Búsqueda: "${state.filters.search}"`);
    if (state.filters.edad) activeParts.push(`Edad: ${state.filters.edad}`);
    if (state.filters.sexo) activeParts.push(`Sexo: ${state.filters.sexo}`);
    if (state.filters.departamento) activeParts.push(`Departamento: ${state.filters.departamento}`);
    if (state.filters.barrio_vereda) activeParts.push(`Ubicación: ${state.filters.barrio_vereda}`);

    const filterNote = activeParts.length > 0 ? ` | Filtros: ${activeParts.join(', ')}` : '';
    els.printMeta.textContent =
      `Fecha de impresión: ${nowFormatted} | Mostrando ${state.registros.length} registros ` +
      `(Total general: ${total} · 0-5 años: ${de0a5} · 6-11 años: ${de6a11} · 12 años: ${de12})${filterNote}`;
  }

  function renderTable() {
    const rows = state.registros;
    const filtersOn = hasActiveFilters();

    els.btnClearFilters.classList.toggle('hidden', !filtersOn);

    if (state.stats.total === 0) {
      els.listadoCounter.textContent = '0 niños registrados todavía';
    } else if (filtersOn) {
      els.listadoCounter.textContent = `Mostrando ${rows.length} de ${state.stats.total} niños registrados (con filtros activos)`;
    } else {
      els.listadoCounter.textContent = `Total: ${rows.length} ${rows.length === 1 ? 'niño registrado' : 'niños registrados'}`;
    }

    els.ninosTbody.innerHTML = '';

    if (rows.length === 0) {
      els.ninosTable.classList.add('hidden');
      els.emptyState.classList.remove('hidden');

      if (filtersOn && state.stats.total > 0) {
        els.emptyTitle.textContent = 'No se encontraron coincidencias';
        els.emptyDesc.textContent =
          'Ningún registro coincide con el buscador o los filtros seleccionados. Pruebe limpiar los filtros.';
        els.btnEmptyResetFilters.classList.remove('hidden');
      } else {
        els.emptyTitle.textContent = 'Aún no hay niños registrados';
        els.emptyDesc.textContent =
          'Los registros realizados en la página principal o desde el formulario inferior aparecerán aquí.';
        els.btnEmptyResetFilters.classList.add('hidden');
      }
      updatePrintMetadata();
      return;
    }

    els.ninosTable.classList.remove('hidden');
    els.emptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();

    rows.forEach((nino, index) => {
      const tr = document.createElement('tr');

      // 1. Número
      const tdNum = document.createElement('td');
      tdNum.className = 'col-num';
      tdNum.setAttribute('data-label', 'N.°');
      tdNum.textContent = String(index + 1);

      // 2. Documento (enmascarado parcialmente en pantalla para privacidad)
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

      // 6. Barrio o vereda (+ municipio y departamento)
      const tdUbicacion = document.createElement('td');
      tdUbicacion.setAttribute('data-label', 'Barrio o vereda');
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

      // 7. Nombre del acudiente
      const tdAcudiente = document.createElement('td');
      tdAcudiente.setAttribute('data-label', 'Acudiente');
      tdAcudiente.textContent = state.privacyMode
        ? maskName(nino.nombre_acudiente)
        : nino.nombre_acudiente;

      // 8. Teléfono
      const tdTel = document.createElement('td');
      tdTel.className = 'phone-cell';
      tdTel.setAttribute('data-label', 'Teléfono');
      tdTel.textContent = state.privacyMode ? maskPhone(nino.telefono) : nino.telefono;

      // 9. Fecha de registro
      const tdFecha = document.createElement('td');
      tdFecha.className = 'date-cell';
      tdFecha.setAttribute('data-label', 'Fecha');
      tdFecha.textContent = formatDate(nino.fecha_registro);

      // 10. Acciones (Editar / Eliminar)
      const tdActions = document.createElement('td');
      tdActions.className = 'col-actions no-print';
      tdActions.setAttribute('data-label', 'Acciones');
      const actionWrap = document.createElement('div');
      actionWrap.className = 'row-actions';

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

      actionWrap.append(btnEdit, btnDelete);
      tdActions.appendChild(actionWrap);

      // 11. Columna solo para impresión (firma/entrega)
      const tdPrintSign = document.createElement('td');
      tdPrintSign.className = 'print-only-col';
      tdPrintSign.textContent = '';

      tr.append(
        tdNum,
        tdDoc,
        tdNombre,
        tdEdad,
        tdSexo,
        tdUbicacion,
        tdAcudiente,
        tdTel,
        tdFecha,
        tdActions,
        tdPrintSign
      );
      frag.appendChild(tr);
    });

    els.ninosTbody.appendChild(frag);
    updatePrintMetadata();
  }

  // ==========================================================================
  // Carga de datos desde la API
  // ==========================================================================
  async function loadRegistros() {
    try {
      const data = await api.listNinos(state.filters);
      state.registros = data.registros || [];
      renderStats(data.stats);
      renderFilterOptions(data.filterOptions);
      renderTable();
    } catch (err) {
      if (err.status === 401) {
        showAuthScreen();
        return;
      }
      showToast(err.message || 'No se pudieron cargar los registros.', 'error');
    }
  }

  async function bootstrapAppData() {
    const [{ ubicaciones }] = await Promise.all([api.getUbicaciones()]);
    state.ubicaciones = ubicaciones || [];
    populateDepartamentos();
    await Promise.all([loadRegistros(), refreshApplicableBarrios('')]);
  }

  // ==========================================================================
  // Modales (Confirmar Eliminación y Configurar Barrios)
  // ==========================================================================
  function openDeleteModal(record) {
    state.pendingDeleteRecord = record;
    els.deleteSummary.innerHTML = '';

    const lines = [
      ['Niño:', record.nombre_nino],
      ['Edad:', formatEdad(record.edad)],
      ['Ubicación:', `${record.barrio_vereda} (${record.municipio}, ${record.departamento})`],
      ['Acudiente:', record.nombre_acudiente],
    ];

    lines.forEach(([label, val]) => {
      const p = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = `${label} `;
      p.append(strong, document.createTextNode(val));
      els.deleteSummary.appendChild(p);
    });

    els.deleteModal.classList.remove('hidden');
    els.btnDeleteCancel.focus();
  }

  function closeDeleteModal() {
    state.pendingDeleteRecord = null;
    els.deleteModal.classList.add('hidden');
  }

  async function confirmDelete() {
    const record = state.pendingDeleteRecord;
    if (!record) return;

    els.btnDeleteConfirm.disabled = true;
    try {
      const res = await api.deleteNino(record.id);
      if (state.editingId === record.id) {
        resetForm(true);
      }
      closeDeleteModal();
      showToast(res.message || 'Registro eliminado correctamente.', 'success');
      await loadRegistros();
    } catch (err) {
      showToast(err.message || 'No se pudo eliminar el registro.', 'error');
    } finally {
      els.btnDeleteConfirm.disabled = false;
    }
  }

  async function openBarriosModal() {
    els.barriosModalError.classList.add('hidden');
    const depto = els.departamento.value;
    const muni = els.municipio.value;

    if (depto && muni) {
      els.barrioScopeCurrent.disabled = false;
      els.barrioScopeCurrent.checked = true;
      els.barrioScopeLabel.textContent = `Asociar a ${muni}, ${depto} (desmarcar para aplicar a todos los municipios)`;
    } else {
      els.barrioScopeCurrent.checked = false;
      els.barrioScopeCurrent.disabled = true;
      els.barrioScopeLabel.textContent =
        'Se guardará como opción general (seleccione Departamento y Municipio primero si desea asociarlo a uno específico)';
    }

    await renderAllBarriosModalList();
    els.barriosModal.classList.remove('hidden');
    els.barrioNewNombre.focus();
  }

  function closeBarriosModal() {
    els.barriosModal.classList.add('hidden');
  }

  async function renderAllBarriosModalList() {
    try {
      const { barrios } = await api.listBarrios();
      state.allBarriosConfig = barrios || [];
      els.barriosConfigList.innerHTML = '';

      if (state.allBarriosConfig.length === 0) {
        els.barriosConfigEmpty.classList.remove('hidden');
        return;
      }

      els.barriosConfigEmpty.classList.add('hidden');
      for (const item of state.allBarriosConfig) {
        const li = document.createElement('li');
        li.className = 'barrio-item';

        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = item.nombre;
        const meta = document.createElement('span');
        meta.className = 'barrio-item-meta';
        meta.textContent =
          item.municipio && item.departamento
            ? `${item.municipio}, ${item.departamento}`
            : item.departamento
            ? item.departamento
            : 'Opción general (todos los municipios)';
        info.append(title, meta);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-row btn-row-delete';
        delBtn.textContent = 'Quitar';
        delBtn.addEventListener('click', async () => {
          try {
            await api.deleteBarrio(item.id);
            await renderAllBarriosModalList();
            await refreshApplicableBarrios(getBarrioValue());
            showToast(`"${item.nombre}" eliminado de la lista.`, 'info');
          } catch (err) {
            showToast(err.message || 'No se pudo quitar la opción.', 'error');
          }
        });

        li.append(info, delBtn);
        els.barriosConfigList.appendChild(li);
      }
    } catch (err) {
      els.barriosModalError.textContent = err.message || 'Error consultando la lista.';
      els.barriosModalError.classList.remove('hidden');
    }
  }

  // ==========================================================================
  // Control de Autenticación y Vistas
  // ==========================================================================
  function showAuthScreen() {
    state.authenticated = false;
    state.user = null;
    els.appView.classList.add('hidden');
    els.authView.classList.remove('hidden');
    els.btnLogout.classList.add('hidden');
    els.btnTogglePrivacy.classList.add('hidden');
    els.dbProviderText.textContent = 'Acceso privado · Protección de datos';
    els.loginUsuario.focus();
  }

  async function showAppScreen(session) {
    state.authenticated = true;
    state.user = session.user;
    state.provider = session.provider || 'sqlite';

    const dbLabel =
      state.provider === 'google-sheets'
        ? 'Google Sheets (REGISTRO_NAVIDAD)'
        : state.provider === 'supabase'
        ? 'Supabase'
        : state.provider === 'github-pages'
        ? 'GitHub Pages (persistente)'
        : 'SQLite local';
    els.dbProviderText.textContent = `Sesión: ${session.user} · BD: ${dbLabel}`;
    els.authView.classList.add('hidden');
    els.appView.classList.remove('hidden');
    els.btnLogout.classList.remove('hidden');
    els.btnTogglePrivacy.classList.remove('hidden');

    await bootstrapAppData();
  }

  // ==========================================================================
  // Eventos
  // ==========================================================================
  els.btnToggleSnow.addEventListener('click', () => {
    if (!window.SnowController) return;
    const on = window.SnowController.toggle();
    els.btnToggleSnow.setAttribute('aria-pressed', String(on));
  });

  els.btnTogglePrivacy.addEventListener('click', () => {
    state.privacyMode = !state.privacyMode;
    els.btnTogglePrivacy.setAttribute('aria-pressed', String(state.privacyMode));
    els.btnTogglePrivacy.classList.toggle('is-active-privacy', state.privacyMode);
    els.privacyBtnLabel.textContent = state.privacyMode ? 'Datos ocultos' : 'Modo privacidad';
    renderTable();
  });

  els.btnTogglePass.addEventListener('click', () => {
    const isPass = els.loginClave.type === 'password';
    els.loginClave.type = isPass ? 'text' : 'password';
  });

  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.loginError.classList.add('hidden');
    const usuario = els.loginUsuario.value.trim();
    const clave = els.loginClave.value;

    if (!usuario || !clave) {
      els.loginError.textContent = 'Ingrese usuario y contraseña para continuar.';
      els.loginError.classList.remove('hidden');
      return;
    }

    els.btnLoginSubmit.disabled = true;
    try {
      const session = await api.login(usuario, clave);
      els.loginForm.reset();
      showToast(session.message || 'Sesión iniciada correctamente.', 'success');
      await showAppScreen(session);
    } catch (err) {
      els.loginError.textContent = err.message || 'No se pudo iniciar sesión.';
      els.loginError.classList.remove('hidden');
    } finally {
      els.btnLoginSubmit.disabled = false;
    }
  });

  els.btnLogout.addEventListener('click', async () => {
    try {
      await api.logout();
      resetForm(true);
      state.registros = [];
      els.ninosTbody.innerHTML = '';
      showToast('Sesión cerrada. Los datos permanecen protegidos.', 'info');
      const session = await api.getSession();
      showAuthScreen(Boolean(session.usingDefaultCredentials));
    } catch {
      showAuthScreen(false);
    }
  });

  // Departamento -> Municipio + barrios aplicables
  els.departamento.addEventListener('change', async () => {
    populateMunicipios(els.departamento.value);
    await refreshApplicableBarrios('');
  });

  els.municipio.addEventListener('change', async () => {
    await refreshApplicableBarrios(getBarrioValue());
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

    const useCurrentScope =
      !els.barrioScopeCurrent.disabled && els.barrioScopeCurrent.checked;

    try {
      const res = await api.createBarrio({
        nombre,
        departamento: useCurrentScope ? els.departamento.value : '',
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

  // Solo dígitos en documento y teléfono (sin consulta ni autocompletado)
  els.numeroDocumento.addEventListener('input', () => {
    const clean = els.numeroDocumento.value.replace(/\D+/g, '');
    if (els.numeroDocumento.value !== clean) {
      els.numeroDocumento.value = clean;
    }
  });

  els.telefono.addEventListener('input', () => {
    const clean = els.telefono.value.replace(/\D+/g, '');
    if (els.telefono.value !== clean) {
      els.telefono.value = clean;
    }
  });

  // Enviar formulario (Registrar niño o Guardar cambios)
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
      }

      resetForm(true);
      showToast(res.message, 'success');
      await loadRegistros();
    } catch (err) {
      if (err.status === 401) {
        showAuthScreen();
        return;
      }
      if (err.errors) {
        showFieldErrors(err.errors);
      }
      const msg =
        err && err.message && !String(err.message).includes('Failed to fetch')
          ? err.message
          : 'Error de conexión con el servidor. Verifique su internet e intente nuevamente.';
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
    showToast('Formulario limpio y listo para un nuevo registro.', 'info');
  });

  els.btnCancelEdit.addEventListener('click', () => {
    resetForm(true);
    showToast('Edición cancelada.', 'info');
  });

  els.btnConsultarRegistrados.addEventListener('click', async () => {
    await loadRegistros();
    els.listadoSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Click en tarjetas estadísticas como atajo de filtro
  els.statCards.forEach((card) => {
    card.addEventListener('click', async () => {
      const edadFilter = card.getAttribute('data-stat-filter') || '';
      els.filterEdad.value = edadFilter;
      state.filters.edad = edadFilter;
      await loadRegistros();
      els.listadoSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Buscador y Filtros
  let searchDebounce = null;
  els.filterSearch.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.filters.search = els.filterSearch.value.trim();
      loadRegistros();
    }, 220);
  });

  els.filterEdad.addEventListener('change', () => {
    state.filters.edad = els.filterEdad.value;
    loadRegistros();
  });

  els.filterSexo.addEventListener('change', () => {
    state.filters.sexo = els.filterSexo.value;
    loadRegistros();
  });

  els.filterDepartamento.addEventListener('change', () => {
    state.filters.departamento = els.filterDepartamento.value;
    loadRegistros();
  });

  els.filterUbicacion.addEventListener('change', () => {
    state.filters.barrio_vereda = els.filterUbicacion.value;
    loadRegistros();
  });

  function clearAllFilters() {
    state.filters = {
      search: '',
      edad: '',
      sexo: '',
      departamento: '',
      barrio_vereda: '',
    };
    els.filterSearch.value = '';
    els.filterEdad.value = '';
    els.filterSexo.value = '';
    els.filterDepartamento.value = '';
    els.filterUbicacion.value = '';
    loadRegistros();
  }

  els.btnClearFilters.addEventListener('click', clearAllFilters);
  els.btnEmptyResetFilters.addEventListener('click', clearAllFilters);

  // Exportar a Excel
  els.btnExportExcel.addEventListener('click', async () => {
    if (state.registros.length === 0) {
      showToast('No hay registros visibles para exportar a Excel.', 'info');
      return;
    }
    try {
      await api.exportExcel(state.filters);
      showToast('Archivo de Excel generado con el listado de niños.', 'success');
    } catch (err) {
      showToast(err.message || 'No se pudo exportar el archivo de Excel.', 'error');
    }
  });

  // Imprimir listado
  els.btnPrintList.addEventListener('click', () => {
    if (state.registros.length === 0) {
      showToast('No hay registros visibles para imprimir.', 'info');
      return;
    }
    updatePrintMetadata();
    window.print();
  });

  // Modal de eliminación
  els.btnDeleteCancel.addEventListener('click', closeDeleteModal);
  els.btnDeleteConfirm.addEventListener('click', confirmDelete);
  els.deleteModal.addEventListener('click', (e) => {
    if (e.target === els.deleteModal) closeDeleteModal();
  });

  // Cerrar modales con tecla Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.deleteModal.classList.contains('hidden')) closeDeleteModal();
      if (!els.barriosModal.classList.contains('hidden')) closeBarriosModal();
    }
  });

  // ==========================================================================
  // Inicialización
  // ==========================================================================
  async function init() {
    populateAgeSelects();
    try {
      const session = await api.getSession();
      if (session.authenticated) {
        await showAppScreen(session);
      } else {
        showAuthScreen(Boolean(session.usingDefaultCredentials));
      }
    } catch (err) {
      showAuthScreen(false);
      showToast('No se pudo verificar la sesión con el servidor.', 'error');
    }
  }

  init();
})();
