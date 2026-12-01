(function () {
  const MONTHS_LONG = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];

  const MONTHS_SHORT = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ];

  const WEEKDAYS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toIso(year, monthIdx, day) {
    return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
  }

  function parseIso(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
    if (!m) return null;
    const year = Number(m[1]);
    const monthIdx = Number(m[2]) - 1;
    const day = Number(m[3]);
    if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, monthIdx, day));
    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== monthIdx ||
      d.getUTCDate() !== day
    ) {
      return null;
    }
    return { year, monthIdx, day };
  }

  function getTodayParts() {
    const now = new Date();
    return {
      year: now.getFullYear(),
      monthIdx: now.getMonth(),
      day: now.getDate(),
    };
  }

  function compareParts(a, b) {
    if (a.year !== b.year) return a.year - b.year;
    if (a.monthIdx !== b.monthIdx) return a.monthIdx - b.monthIdx;
    return a.day - b.day;
  }

  function calcAge(parts, today) {
    let age = today.year - parts.year;
    const mDiff = today.monthIdx - parts.monthIdx;
    if (mDiff < 0 || (mDiff === 0 && today.day < parts.day)) {
      age -= 1;
    }
    return age;
  }

  function formatDisplayDate(parts) {
    if (!parts) return '';
    return `${parts.day} de ${MONTHS_LONG[parts.monthIdx].toLowerCase()} de ${parts.year}`;
  }

  const instances = new WeakMap();

  function attachBirthDatePicker(inputEl, options = {}) {
    if (!inputEl) return null;
    if (instances.has(inputEl)) return instances.get(inputEl);

    const maxAge = Number.isInteger(options.maxAge) ? options.maxAge : 12;
    const placeholder = options.placeholder || 'Seleccione la fecha de nacimiento...';

    const today = getTodayParts();
    // Min selectable date: exactly (maxAge + 1) years ago + 1 day (so age <= maxAge)
    const minDateObj = new Date(today.year - (maxAge + 1), today.monthIdx, today.day + 1);
    const minParts = {
      year: minDateObj.getFullYear(),
      monthIdx: minDateObj.getMonth(),
      day: minDateObj.getDate(),
    };

    // Hide native date input cleanly while keeping its value, id, name & events
    inputEl.classList.add('dp-native-hidden');
    inputEl.setAttribute('tabindex', '-1');
    inputEl.setAttribute('aria-hidden', 'true');

    const root = document.createElement('div');
    root.className = 'dp-root';

    const parentWrap = inputEl.closest('.date-input-wrap');
    if (parentWrap) {
      parentWrap.classList.add('dp-wrap-reset');
      parentWrap.appendChild(root);
    } else {
      inputEl.insertAdjacentElement('afterend', root);
    }

    // Trigger
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'dp-trigger form-control';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');

    const calIcon = document.createElement('span');
    calIcon.className = 'dp-cal-icon';
    calIcon.setAttribute('aria-hidden', 'true');
    calIcon.innerHTML =
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';

    const triggerText = document.createElement('span');
    triggerText.className = 'dp-trigger-text dp-placeholder';
    triggerText.textContent = placeholder;

    const triggerRight = document.createElement('span');
    triggerRight.className = 'dp-trigger-actions';

    const clearBtn = document.createElement('span');
    clearBtn.className = 'dp-clear-btn hidden';
    clearBtn.setAttribute('role', 'button');
    clearBtn.setAttribute('aria-label', 'Limpiar fecha');
    clearBtn.title = 'Limpiar fecha';
    clearBtn.textContent = '×';

    const chevron = document.createElement('span');
    chevron.className = 'dp-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 8 10 12 14 8"/></svg>';

    triggerRight.append(clearBtn, chevron);
    trigger.append(calIcon, triggerText, triggerRight);

    // Popover panel
    const panel = document.createElement('div');
    panel.className = 'dp-panel hidden';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Seleccionar fecha de nacimiento');

    // Header
    const header = document.createElement('div');
    header.className = 'dp-header';

    const btnPrev = document.createElement('button');
    btnPrev.type = 'button';
    btnPrev.className = 'dp-nav-btn';
    btnPrev.setAttribute('aria-label', 'Mes anterior');
    btnPrev.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="12 15 7 10 12 5"/></svg>';

    const headerSelectors = document.createElement('div');
    headerSelectors.className = 'dp-header-selectors';

    const btnMonth = document.createElement('button');
    btnMonth.type = 'button';
    btnMonth.className = 'dp-selector-pill';

    const btnYear = document.createElement('button');
    btnYear.type = 'button';
    btnYear.className = 'dp-selector-pill dp-selector-year';

    headerSelectors.append(btnMonth, btnYear);

    const btnNext = document.createElement('button');
    btnNext.type = 'button';
    btnNext.className = 'dp-nav-btn';
    btnNext.setAttribute('aria-label', 'Mes siguiente');
    btnNext.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="8 5 13 10 8 15"/></svg>';

    header.append(btnPrev, headerSelectors, btnNext);

    // Body container (switches cleanly between 'days', 'months', 'years')
    const body = document.createElement('div');
    body.className = 'dp-body';

    // Footer
    const footer = document.createElement('div');
    footer.className = 'dp-footer';

    const footerHint = document.createElement('span');
    footerHint.className = 'dp-footer-hint';

    const footerClear = document.createElement('button');
    footerClear.type = 'button';
    footerClear.className = 'dp-footer-btn';
    footerClear.textContent = 'Limpiar';

    footer.append(footerHint, footerClear);

    panel.append(header, body, footer);
    root.append(trigger, panel);

    // State
    let selectedParts = parseIso(inputEl.value);
    let viewYear = selectedParts ? selectedParts.year : today.year;
    let viewMonth = selectedParts ? selectedParts.monthIdx : today.monthIdx;
    let mode = 'days'; // 'days' | 'months' | 'years'
    let isOpen = false;
    let isDisabled = Boolean(inputEl.disabled);
    let allowClear = true;

    function isDateSelectable(parts) {
      return compareParts(parts, minParts) >= 0 && compareParts(parts, today) <= 0;
    }

    function updateTrigger() {
      selectedParts = parseIso(inputEl.value);
      trigger.disabled = isDisabled;
      if (selectedParts) {
        triggerText.textContent = formatDisplayDate(selectedParts);
        triggerText.classList.remove('dp-placeholder');
        clearBtn.classList.toggle('hidden', isDisabled || !allowClear);
      } else {
        triggerText.textContent = placeholder;
        triggerText.classList.add('dp-placeholder');
        clearBtn.classList.add('hidden');
      }
      trigger.classList.toggle('is-invalid', inputEl.classList.contains('is-invalid'));
    }

    function updateHeaderAndFooter() {
      btnMonth.innerHTML = `<span>${MONTHS_LONG[viewMonth]}</span><span class="dp-pill-caret">▾</span>`;
      btnYear.innerHTML = `<span>${viewYear}</span><span class="dp-pill-caret">▾</span>`;
      btnMonth.classList.toggle('is-active', mode === 'months');
      btnYear.classList.toggle('is-active', mode === 'years');

      const navDisabled = mode !== 'days';
      const atMinMonth =
        viewYear < minParts.year ||
        (viewYear === minParts.year && viewMonth <= minParts.monthIdx);
      const atMaxMonth =
        viewYear > today.year || (viewYear === today.year && viewMonth >= today.monthIdx);

      btnPrev.disabled = navDisabled || atMinMonth;
      btnNext.disabled = navDisabled || atMaxMonth;

      if (selectedParts) {
        const age = calcAge(selectedParts, today);
        if (age >= 0 && age <= maxAge) {
          footerHint.textContent = `Edad: ${age} ${age === 1 ? 'año' : 'años'}`;
          footerHint.classList.add('has-age');
        } else {
          footerHint.textContent = `Niños de 0 a ${maxAge} años`;
          footerHint.classList.remove('has-age');
        }
        footerClear.classList.toggle('hidden', !allowClear);
      } else {
        footerHint.textContent = `Niños de 0 a ${maxAge} años`;
        footerHint.classList.remove('has-age');
        footerClear.classList.add('hidden');
      }
    }

    function commitDate(parts) {
      selectedParts = parts;
      inputEl.value = parts ? toIso(parts.year, parts.monthIdx, parts.day) : '';
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      inputEl.dispatchEvent(new Event('change', { bubbles: true }));
      updateTrigger();
      updateHeaderAndFooter();
    }

    function renderDays() {
      body.innerHTML = '';

      const weekdaysRow = document.createElement('div');
      weekdaysRow.className = 'dp-weekdays';
      for (const wd of WEEKDAYS) {
        const cell = document.createElement('span');
        cell.className = 'dp-weekday';
        cell.textContent = wd;
        weekdaysRow.appendChild(cell);
      }

      const grid = document.createElement('div');
      grid.className = 'dp-days-grid';

      const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

      for (let i = 0; i < firstDayOfWeek; i += 1) {
        const emptyCell = document.createElement('span');
        emptyCell.className = 'dp-day-spacer';
        grid.appendChild(emptyCell);
      }

      for (let day = 1; day <= daysInMonth; day += 1) {
        const parts = { year: viewYear, monthIdx: viewMonth, day };
        const selectable = isDateSelectable(parts);
        const isSelected = selectedParts && compareParts(parts, selectedParts) === 0;
        const isToday = compareParts(parts, today) === 0;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dp-day';
        if (isSelected) btn.classList.add('is-selected');
        if (isToday) btn.classList.add('is-today');
        if (!selectable) {
          btn.disabled = true;
          btn.classList.add('is-disabled');
        }
        btn.textContent = String(day);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!selectable) return;
          commitDate(parts);
          close();
        });
        grid.appendChild(btn);
      }

      body.append(weekdaysRow, grid);
    }

    function renderMonths() {
      body.innerHTML = '';
      const grid = document.createElement('div');
      grid.className = 'dp-grid-picker';

      for (let m = 0; m < 12; m += 1) {
        const monthStart = { year: viewYear, monthIdx: m, day: 1 };
        const lastDay = new Date(viewYear, m + 1, 0).getDate();
        const monthEnd = { year: viewYear, monthIdx: m, day: lastDay };
        const hasAnySelectable =
          compareParts(monthEnd, minParts) >= 0 && compareParts(monthStart, today) <= 0;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `dp-grid-cell${m === viewMonth ? ' is-selected' : ''}`;
        btn.textContent = MONTHS_SHORT[m];
        if (!hasAnySelectable) {
          btn.disabled = true;
          btn.classList.add('is-disabled');
        }
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!hasAnySelectable) return;
          viewMonth = m;
          mode = 'days';
          render();
        });
        grid.appendChild(btn);
      }

      body.appendChild(grid);
    }

    function renderYears() {
      body.innerHTML = '';
      const hint = document.createElement('div');
      hint.className = 'dp-sub-hint';
      hint.textContent = 'Seleccione el año de nacimiento';

      const grid = document.createElement('div');
      grid.className = 'dp-grid-picker dp-years-grid';

      for (let y = today.year; y >= minParts.year; y -= 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `dp-grid-cell${y === viewYear ? ' is-selected' : ''}`;
        btn.textContent = String(y);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          viewYear = y;
          // Clamp viewMonth if outside valid range for chosen year
          if (viewYear === today.year && viewMonth > today.monthIdx) {
            viewMonth = today.monthIdx;
          } else if (viewYear === minParts.year && viewMonth < minParts.monthIdx) {
            viewMonth = minParts.monthIdx;
          }
          mode = 'months';
          render();
        });
        grid.appendChild(btn);
      }

      body.append(hint, grid);
    }

    function render() {
      updateHeaderAndFooter();
      if (mode === 'years') {
        renderYears();
      } else if (mode === 'months') {
        renderMonths();
      } else {
        renderDays();
      }
    }

    function open() {
      if (isDisabled || isOpen) return;
      isOpen = true;
      selectedParts = parseIso(inputEl.value);
      if (selectedParts) {
        viewYear = selectedParts.year;
        viewMonth = selectedParts.monthIdx;
        mode = 'days';
      } else {
        viewYear = today.year;
        viewMonth = today.monthIdx;
        mode = 'years'; // 1-tap birth year selection first when empty!
      }
      panel.classList.remove('hidden');
      root.classList.add('is-open');
      const formGroup = root.closest('.form-group');
      if (formGroup) formGroup.classList.add('has-open-popover');
      trigger.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      render();
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      panel.classList.add('hidden');
      root.classList.remove('is-open');
      const formGroup = root.closest('.form-group');
      if (formGroup) formGroup.classList.remove('has-open-popover');
      trigger.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
    }

    // Events
    trigger.addEventListener('click', (e) => {
      if (e.target === clearBtn) return;
      e.stopPropagation();
      if (isOpen) close();
      else open();
    });

    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      commitDate(null);
      if (isOpen) render();
    });

    btnPrev.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btnPrev.disabled) return;
      viewMonth -= 1;
      if (viewMonth < 0) {
        viewMonth = 11;
        viewYear -= 1;
      }
      render();
    });

    btnNext.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btnNext.disabled) return;
      viewMonth += 1;
      if (viewMonth > 11) {
        viewMonth = 0;
        viewYear += 1;
      }
      render();
    });

    btnMonth.addEventListener('click', (e) => {
      e.stopPropagation();
      mode = mode === 'months' ? 'days' : 'months';
      render();
    });

    btnYear.addEventListener('click', (e) => {
      e.stopPropagation();
      mode = mode === 'years' ? 'days' : 'years';
      render();
    });

    footerClear.addEventListener('click', (e) => {
      e.stopPropagation();
      commitDate(null);
      mode = 'years';
      render();
    });

    panel.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    document.addEventListener('click', (e) => {
      if (!isOpen) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.includes(root) || root.contains(e.target)) return;
      close();
    });

    document.addEventListener('keydown', (e) => {
      if (isOpen && e.key === 'Escape') {
        e.preventDefault();
        close();
        trigger.focus();
      }
    });

    // Keep visual trigger in sync when form resets or validation class changes
    const form = inputEl.closest('form');
    if (form) {
      form.addEventListener('reset', () => {
        requestAnimationFrame(() => {
          close();
          updateTrigger();
        });
      });
    }

    const observer = new MutationObserver(() => {
      trigger.classList.toggle('is-invalid', inputEl.classList.contains('is-invalid'));
    });
    observer.observe(inputEl, { attributes: true, attributeFilter: ['class'] });

    // Associate label click with trigger
    const label = inputEl.id
      ? document.querySelector(`label[for="${CSS.escape(inputEl.id)}"]`)
      : null;
    if (label) {
      label.addEventListener('click', (e) => {
        e.preventDefault();
        trigger.focus();
        open();
      });
    }

    // Intercept focus on hidden input (e.g. validation error focus)
    inputEl.addEventListener('focus', () => {
      trigger.focus();
    });

    updateTrigger();

    const api = {
      sync: updateTrigger,
      open,
      close,
      focus: () => trigger.focus(),
      setDisabled(disabled) {
        isDisabled = Boolean(disabled);
        inputEl.disabled = isDisabled;
        if (isDisabled) close();
        updateTrigger();
      },
      setAllowClear(allow) {
        allowClear = Boolean(allow);
        updateTrigger();
        if (isOpen) updateHeaderAndFooter();
      },
    };
    instances.set(inputEl, api);
    return api;
  }

  window.BirthDatePicker = {
    attach: attachBirthDatePicker,
    sync(inputEl) {
      const inst = inputEl && instances.get(inputEl);
      if (inst) inst.sync();
    },
    setDisabled(inputEl, disabled) {
      const inst = inputEl && instances.get(inputEl);
      if (inst) inst.setDisabled(disabled);
    },
    setAllowClear(inputEl, allow) {
      const inst = inputEl && instances.get(inputEl);
      if (inst) inst.setAllowClear(allow);
    },
  };
})();
