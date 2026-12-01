(function () {
  const DEBOUNCE_MS = 400;
  const VALID_DOC_REGEX = /^[0-9]{5,15}$/;

  window.attachIdentityLookup = function attachIdentityLookup({
    tipoEl,
    numeroEl,
    consentEl,
    statusEl,
    nombreEl,
    fechaEl,
    edadEl,
    sexoEl,
    maxAge = 12,
    requireConsent = true,
  }) {
    const api = window.NavidadAPI;
    let debounceTimer = null;
    let abortController = null;
    let lastQueriedKey = '';
    let suppressed = false;

    function renderStatus(kind, text) {
      statusEl.innerHTML = '';
      if (!kind || !text) {
        statusEl.className = 'lookup-status form-group-span-2 hidden';
        return;
      }

      statusEl.className = `lookup-status lookup-status-${kind} form-group-span-2`;

      if (kind === 'loading') {
        const spinner = document.createElement('span');
        spinner.className = 'lookup-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        statusEl.appendChild(spinner);
      } else {
        const icon = document.createElement('span');
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent =
          kind === 'found'
            ? '✅'
            : kind === 'not-found'
            ? '🔎'
            : kind === 'unavailable'
            ? 'ℹ️'
            : '⚠️';
        statusEl.appendChild(icon);
      }

      const span = document.createElement('span');
      span.textContent = text;
      statusEl.appendChild(span);
    }

    function clearAutofillHighlights() {
      [nombreEl, fechaEl, edadEl, sexoEl].forEach((el) => {
        if (el) el.classList.remove('is-autofilled');
      });
    }

    function applyAgeFromBirthDate(isoDate) {
      const edadErrEl = document.getElementById('err-edad');
      const fechaErrEl = document.getElementById('err-fecha_nacimiento');
      if (fechaErrEl) fechaErrEl.textContent = '';

      if (!isoDate) return;

      const calcAge = api.calcularEdadDesdeFecha(isoDate);
      if (calcAge === null) {
        if (fechaErrEl) fechaErrEl.textContent = 'Ingrese una fecha de nacimiento válida (no futura).';
        if (fechaEl) fechaEl.classList.add('is-invalid');
        return;
      }

      if (fechaEl) fechaEl.classList.remove('is-invalid');

      if (calcAge > maxAge) {
        edadEl.value = '';
        edadEl.classList.add('is-invalid');
        if (edadErrEl) {
          edadErrEl.textContent = `La fecha de nacimiento corresponde a ${calcAge} años y supera el límite permitido de ${maxAge} años.`;
        }
        return;
      }

      edadEl.classList.remove('is-invalid');
      if (edadErrEl) edadErrEl.textContent = '';
      edadEl.value = String(calcAge);
      edadEl.classList.add('is-autofilled');
    }

    function cancelPending() {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (abortController) {
        abortController.abort();
        abortController = null;
      }
    }

    async function runLookup() {
      if (suppressed) return;

      const tipo = tipoEl.value.trim();
      const numero = numeroEl.value.replace(/\D+/g, '');

      if (!tipo || !VALID_DOC_REGEX.test(numero)) {
        renderStatus(null, '');
        return;
      }

      const consentGiven = consentEl ? Boolean(consentEl.checked) : true;
      if (requireConsent && !consentGiven) {
        renderStatus(
          'unavailable',
          'Marque la autorización de tratamiento de datos (Ley 1581 de 2012) para habilitar la consulta automática.'
        );
        return;
      }

      const key = `${tipo}|${numero}`;
      if (key === lastQueriedKey) return;

      cancelPending();
      abortController = new AbortController();
      lastQueriedKey = key;

      renderStatus('loading', 'Consultando información...');

      const result = await api.consultarIdentidad({
        tipo_documento: tipo,
        numero_documento: numero,
        autorizacion_datos: consentGiven,
        signal: abortController.signal,
      });

      if (!result || result.status === 'aborted') return;

      if (result.status === 'found' && result.data) {
        const d = result.data;
        clearAutofillHighlights();

        if (d.nombre_completo) {
          nombreEl.value = d.nombre_completo;
          nombreEl.classList.add('is-autofilled');
          nombreEl.classList.remove('is-invalid');
          const errNombre = document.getElementById('err-nombre_nino');
          if (errNombre) errNombre.textContent = '';
        }

        if (d.fecha_nacimiento && fechaEl) {
          fechaEl.value = d.fecha_nacimiento;
          fechaEl.classList.add('is-autofilled');
          applyAgeFromBirthDate(d.fecha_nacimiento);
        } else if (Number.isInteger(d.edad)) {
          if (d.edad >= 0 && d.edad <= maxAge) {
            edadEl.value = String(d.edad);
            edadEl.classList.add('is-autofilled');
            edadEl.classList.remove('is-invalid');
            const errEdad = document.getElementById('err-edad');
            if (errEdad) errEdad.textContent = '';
          } else {
            edadEl.value = '';
            edadEl.classList.add('is-invalid');
            const errEdad = document.getElementById('err-edad');
            if (errEdad) {
              errEdad.textContent = `La persona consultada tiene ${d.edad} años y supera el límite permitido de ${maxAge} años.`;
            }
          }
        }

        if (d.sexo && ['Niño', 'Niña'].includes(d.sexo)) {
          sexoEl.value = d.sexo;
          sexoEl.classList.add('is-autofilled');
          sexoEl.classList.remove('is-invalid');
          const errSexo = document.getElementById('err-sexo');
          if (errSexo) errSexo.textContent = '';
        }

        renderStatus('found', 'Información encontrada correctamente.');
        return;
      }

      if (result.status === 'not_found') {
        renderStatus('not-found', 'Documento no encontrado.');
        return;
      }

      if (result.status === 'unavailable') {
        renderStatus('unavailable', result.message || 'Servicio temporalmente no disponible.');
        return;
      }

      renderStatus('error', result.message || 'No fue posible realizar la consulta.');
    }

    function scheduleLookup() {
      if (suppressed) return;
      cancelPending();

      const tipo = tipoEl.value.trim();
      const numero = numeroEl.value.replace(/\D+/g, '');

      if (!tipo || !VALID_DOC_REGEX.test(numero)) {
        lastQueriedKey = '';
        renderStatus(null, '');
        return;
      }

      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        runLookup();
      }, DEBOUNCE_MS);
    }

    // Solo dígitos en número de documento + debounce de 400ms
    numeroEl.addEventListener('input', () => {
      const clean = numeroEl.value.replace(/\D+/g, '');
      if (numeroEl.value !== clean) numeroEl.value = clean;
      lastQueriedKey = '';
      scheduleLookup();
    });

    tipoEl.addEventListener('change', () => {
      lastQueriedKey = '';
      scheduleLookup();
    });

    if (consentEl) {
      consentEl.addEventListener('change', () => {
        if (consentEl.checked) {
          lastQueriedKey = '';
          scheduleLookup();
        }
      });
    }

    if (fechaEl) {
      // Limitar fecha máxima al día actual en el selector nativo
      const todayIso = new Date().toISOString().slice(0, 10);
      fechaEl.max = todayIso;
      fechaEl.addEventListener('change', () => {
        applyAgeFromBirthDate(fechaEl.value);
      });
    }

    return {
      reset() {
        cancelPending();
        lastQueriedKey = '';
        clearAutofillHighlights();
        renderStatus(null, '');
      },
      suppressWhile(fn) {
        suppressed = true;
        cancelPending();
        try {
          fn();
        } finally {
          lastQueriedKey = `${tipoEl.value.trim()}|${numeroEl.value.replace(/\D+/g, '')}`;
          suppressed = false;
        }
      },
    };
  };
})();
