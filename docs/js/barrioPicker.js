(function () {
  function normKey(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function createBarrioPicker(options) {
    const container = options.container;
    const onChange = typeof options.onChange === 'function' ? options.onChange : () => {};
    const onManualRequest =
      typeof options.onManualRequest === 'function' ? options.onManualRequest : () => {};

    if (!container) return null;

    let groups = [];
    let allItems = [];
    let selectedValue = '';
    let activeTab = 'all';
    let searchQuery = '';
    let isOpen = false;
    let isDisabled = true;
    let disabledText = 'Primero seleccione un municipio...';
    let highlightedIndex = -1;
    let visibleOptions = [];

    container.classList.add('bp-root');
    container.innerHTML = '';

    // Trigger button
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.id = options.triggerId || 'barrio_vereda_trigger';
    trigger.className = 'bp-trigger form-control';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.disabled = true;

    const triggerContent = document.createElement('span');
    triggerContent.className = 'bp-trigger-content';

    const triggerLabel = document.createElement('span');
    triggerLabel.className = 'bp-trigger-text bp-placeholder';
    triggerLabel.textContent = disabledText;

    const triggerBadge = document.createElement('span');
    triggerBadge.className = 'bp-trigger-badge hidden';

    triggerContent.append(triggerLabel, triggerBadge);

    const triggerActions = document.createElement('span');
    triggerActions.className = 'bp-trigger-actions';

    const clearBtn = document.createElement('span');
    clearBtn.className = 'bp-clear-btn hidden';
    clearBtn.setAttribute('role', 'button');
    clearBtn.setAttribute('aria-label', 'Limpiar selección');
    clearBtn.title = 'Limpiar selección';
    clearBtn.textContent = '×';

    const chevron = document.createElement('span');
    chevron.className = 'bp-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 8 10 12 14 8"/></svg>';

    triggerActions.append(clearBtn, chevron);
    trigger.append(triggerContent, triggerActions);

    // Dropdown panel
    const panel = document.createElement('div');
    panel.className = 'bp-panel hidden';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Selector de barrio, corregimiento o vereda');

    // Search header
    const searchWrap = document.createElement('div');
    searchWrap.className = 'bp-search-wrap';

    const searchIcon = document.createElement('span');
    searchIcon.className = 'bp-search-icon';
    searchIcon.setAttribute('aria-hidden', 'true');
    searchIcon.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'bp-search-input';
    searchInput.placeholder = 'Buscar barrio, corregimiento o vereda...';
    searchInput.autocomplete = 'off';
    searchInput.spellcheck = false;
    searchInput.setAttribute('aria-label', 'Buscar barrio, corregimiento o vereda');

    const searchClear = document.createElement('button');
    searchClear.type = 'button';
    searchClear.className = 'bp-search-clear hidden';
    searchClear.setAttribute('aria-label', 'Borrar búsqueda');
    searchClear.textContent = '×';

    searchWrap.append(searchIcon, searchInput, searchClear);

    // Category tabs
    const tabsBar = document.createElement('div');
    tabsBar.className = 'bp-tabs';
    tabsBar.setAttribute('role', 'tablist');

    // Scrollable list
    const listEl = document.createElement('div');
    listEl.className = 'bp-list';
    listEl.setAttribute('role', 'listbox');

    // Footer manual option
    const footer = document.createElement('div');
    footer.className = 'bp-footer';

    const footerHint = document.createElement('span');
    footerHint.className = 'bp-footer-hint';
    footerHint.textContent = '¿No aparece en la lista?';

    const footerBtn = document.createElement('button');
    footerBtn.type = 'button';
    footerBtn.className = 'bp-footer-btn';
    footerBtn.textContent = 'Escribir manualmente';

    footer.append(footerHint, footerBtn);
    panel.append(searchWrap, tabsBar, listEl, footer);
    container.append(trigger, panel);

    function findItemMeta(val) {
      if (!val) return null;
      return allItems.find((item) => item.name === val) || null;
    }

    function updateTriggerUI() {
      if (isDisabled) {
        trigger.disabled = true;
        triggerLabel.textContent = disabledText;
        triggerLabel.classList.add('bp-placeholder');
        triggerBadge.className = 'bp-trigger-badge hidden';
        clearBtn.classList.add('hidden');
        return;
      }

      trigger.disabled = false;
      if (selectedValue) {
        const meta = findItemMeta(selectedValue);
        triggerLabel.textContent = selectedValue;
        triggerLabel.classList.remove('bp-placeholder');
        if (meta && meta.badgeLabel) {
          triggerBadge.textContent = meta.badgeLabel;
          triggerBadge.className = `bp-trigger-badge bp-badge-${meta.groupId}`;
        } else {
          triggerBadge.className = 'bp-trigger-badge hidden';
        }
        clearBtn.classList.remove('hidden');
      } else {
        triggerLabel.textContent = 'Seleccione barrio, corregimiento o vereda...';
        triggerLabel.classList.add('bp-placeholder');
        triggerBadge.className = 'bp-trigger-badge hidden';
        clearBtn.classList.add('hidden');
      }
    }

    function renderTabs() {
      tabsBar.innerHTML = '';
      if (groups.length <= 1) {
        tabsBar.classList.add('hidden');
        return;
      }
      tabsBar.classList.remove('hidden');

      const q = normKey(searchQuery);
      const countMatching = (items) => {
        if (!q) return items.length;
        return items.filter((item) => item.norm.includes(q)).length;
      };

      const totalCount = countMatching(allItems);
      const tabDefs = [
        { id: 'all', label: 'Todos', count: totalCount },
        ...groups.map((g) => ({
          id: g.id,
          label: g.shortLabel || g.label,
          count: countMatching(g.items),
        })),
      ];

      for (const tab of tabDefs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bp-tab${activeTab === tab.id ? ' is-active' : ''}`;
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(activeTab === tab.id));

        const lbl = document.createElement('span');
        lbl.textContent = tab.label;

        const cnt = document.createElement('span');
        cnt.className = 'bp-tab-count';
        cnt.textContent = String(tab.count);

        btn.append(lbl, cnt);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          activeTab = tab.id;
          highlightedIndex = -1;
          renderTabs();
          renderList();
        });
        tabsBar.appendChild(btn);
      }
    }

    function renderHighlightedText(containerEl, text, rawQuery) {
      const q = normKey(rawQuery);
      if (!q) {
        containerEl.textContent = text;
        return;
      }
      const normText = normKey(text);
      const idx = normText.indexOf(q);
      if (idx === -1) {
        containerEl.textContent = text;
        return;
      }
      // Map normalized index back safely when lengths match (common in Spanish)
      if (normText.length === text.length) {
        const before = text.slice(0, idx);
        const match = text.slice(idx, idx + q.length);
        const after = text.slice(idx + q.length);
        if (before) containerEl.appendChild(document.createTextNode(before));
        const mark = document.createElement('mark');
        mark.className = 'bp-highlight';
        mark.textContent = match;
        containerEl.appendChild(mark);
        if (after) containerEl.appendChild(document.createTextNode(after));
      } else {
        containerEl.textContent = text;
      }
    }

    function renderList() {
      listEl.innerHTML = '';
      visibleOptions = [];
      const q = normKey(searchQuery);

      const targetGroups =
        activeTab === 'all' ? groups : groups.filter((g) => g.id === activeTab);

      let totalRendered = 0;

      for (const group of targetGroups) {
        const matched = q ? group.items.filter((item) => item.norm.includes(q)) : group.items;
        if (matched.length === 0) continue;

        if (activeTab === 'all') {
          const header = document.createElement('div');
          header.className = `bp-group-header bp-group-${group.id}`;

          const headerLeft = document.createElement('span');
          headerLeft.className = 'bp-group-title';
          headerLeft.textContent = group.label;

          const headerCount = document.createElement('span');
          headerCount.className = 'bp-group-count';
          headerCount.textContent = String(matched.length);

          header.append(headerLeft, headerCount);
          listEl.appendChild(header);
        }

        for (const item of matched) {
          const optIdx = visibleOptions.length;
          const isSelected = item.name === selectedValue;
          const optBtn = document.createElement('button');
          optBtn.type = 'button';
          optBtn.className = `bp-option${isSelected ? ' is-selected' : ''}`;
          optBtn.setAttribute('role', 'option');
          optBtn.setAttribute('aria-selected', String(isSelected));
          optBtn.dataset.index = String(optIdx);

          const nameSpan = document.createElement('span');
          nameSpan.className = 'bp-option-name';
          renderHighlightedText(nameSpan, item.name, searchQuery);

          const rightSpan = document.createElement('span');
          rightSpan.className = 'bp-option-meta';

          if (q && activeTab === 'all' && item.badgeLabel) {
            const pill = document.createElement('span');
            pill.className = `bp-option-badge bp-badge-${item.groupId}`;
            pill.textContent = item.badgeLabel;
            rightSpan.appendChild(pill);
          }

          if (isSelected) {
            const check = document.createElement('span');
            check.className = 'bp-option-check';
            check.setAttribute('aria-hidden', 'true');
            check.textContent = '✓';
            rightSpan.appendChild(check);
          }

          optBtn.append(nameSpan, rightSpan);
          optBtn.addEventListener('click', () => {
            selectValue(item.name);
          });

          listEl.appendChild(optBtn);
          visibleOptions.push({ el: optBtn, value: item.name });
          totalRendered += 1;
        }
      }

      if (totalRendered === 0) {
        const empty = document.createElement('div');
        empty.className = 'bp-empty';

        const emptyMsg = document.createElement('p');
        emptyMsg.className = 'bp-empty-text';
        emptyMsg.textContent = searchQuery.trim()
          ? `No se encontró «${searchQuery.trim()}» en esta lista.`
          : 'No hay ubicaciones en esta categoría.';

        empty.appendChild(emptyMsg);

        if (searchQuery.trim()) {
          const useManualBtn = document.createElement('button');
          useManualBtn.type = 'button';
          useManualBtn.className = 'bp-empty-action';
          useManualBtn.textContent = `Usar «${searchQuery.trim()}» manualmente`;
          useManualBtn.addEventListener('click', () => {
            const typed = searchQuery.trim();
            close();
            onManualRequest(typed);
          });
          empty.appendChild(useManualBtn);
        }

        listEl.appendChild(empty);
      }
    }

    function updateHighlight(nextIdx) {
      if (visibleOptions.length === 0) {
        highlightedIndex = -1;
        return;
      }
      if (nextIdx < 0) nextIdx = visibleOptions.length - 1;
      if (nextIdx >= visibleOptions.length) nextIdx = 0;

      if (highlightedIndex >= 0 && visibleOptions[highlightedIndex]) {
        visibleOptions[highlightedIndex].el.classList.remove('is-highlighted');
      }
      highlightedIndex = nextIdx;
      const target = visibleOptions[highlightedIndex];
      if (target) {
        target.el.classList.add('is-highlighted');
        target.el.scrollIntoView({ block: 'nearest' });
      }
    }

    function selectValue(val) {
      selectedValue = val;
      trigger.classList.remove('is-invalid');
      updateTriggerUI();
      close();
      onChange(val);
    }

    function open() {
      if (isDisabled || isOpen) return;
      isOpen = true;
      searchQuery = '';
      searchInput.value = '';
      searchClear.classList.add('hidden');
      highlightedIndex = -1;
      panel.classList.remove('hidden');
      container.classList.add('is-open');
      const formGroup = container.closest('.form-group');
      if (formGroup) formGroup.classList.add('has-open-popover');
      trigger.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      renderTabs();
      renderList();

      // Scroll selected item into view if present
      const selEntry = visibleOptions.find((o) => o.value === selectedValue);
      if (selEntry) {
        requestAnimationFrame(() => {
          selEntry.el.scrollIntoView({ block: 'center' });
        });
      }

      // Focus search on desktop (avoid forcing virtual keyboard jump on tiny touch screens)
      if (window.innerWidth > 640) {
        requestAnimationFrame(() => searchInput.focus());
      }
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      panel.classList.add('hidden');
      container.classList.remove('is-open');
      const formGroup = container.closest('.form-group');
      if (formGroup) formGroup.classList.remove('has-open-popover');
      trigger.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
    }

    // Events
    trigger.addEventListener('click', (e) => {
      if (e.target === clearBtn) return;
      if (isOpen) {
        close();
      } else {
        open();
      }
    });

    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isDisabled) return;
      selectedValue = '';
      updateTriggerUI();
      onChange('');
      if (isOpen) {
        renderList();
      }
    });

    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      searchClear.classList.toggle('hidden', !searchQuery);
      highlightedIndex = -1;
      renderTabs();
      renderList();
    });

    searchClear.addEventListener('click', () => {
      searchQuery = '';
      searchInput.value = '';
      searchClear.classList.add('hidden');
      highlightedIndex = -1;
      renderTabs();
      renderList();
      searchInput.focus();
    });

    footerBtn.addEventListener('click', () => {
      const typed = searchQuery.trim();
      close();
      onManualRequest(typed);
    });

    container.addEventListener('keydown', (e) => {
      if (!isOpen) {
        if ((e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') && e.target === trigger) {
          e.preventDefault();
          open();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        trigger.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateHighlight(highlightedIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateHighlight(highlightedIndex - 1);
      } else if (e.key === 'Enter' && highlightedIndex >= 0 && visibleOptions[highlightedIndex]) {
        e.preventDefault();
        selectValue(visibleOptions[highlightedIndex].value);
        trigger.focus();
      }
    });

    panel.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    document.addEventListener('click', (e) => {
      if (!isOpen) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.includes(container) || container.contains(e.target)) return;
      close();
    });

    return {
      setDisabled(disabled, placeholder) {
        isDisabled = Boolean(disabled);
        if (placeholder) disabledText = placeholder;
        if (isDisabled) {
          selectedValue = '';
          close();
        }
        updateTriggerUI();
      },
      setGroups(rawGroups, valueToSet = '') {
        groups = (rawGroups || [])
          .filter((g) => g && Array.isArray(g.items) && g.items.length > 0)
          .map((g) => ({
            id: g.id || 'otros',
            label: g.label,
            shortLabel: g.shortLabel || g.label,
            badgeLabel: g.badgeLabel || '',
            items: g.items.map((name) => ({
              name,
              norm: normKey(name),
              groupId: g.id || 'otros',
              badgeLabel: g.badgeLabel || '',
            })),
          }));

        allItems = groups.flatMap((g) => g.items);
        isDisabled = allItems.length === 0;
        activeTab = 'all';
        selectedValue =
          valueToSet && allItems.some((item) => item.name === valueToSet) ? valueToSet : '';
        updateTriggerUI();
        if (isOpen) {
          renderTabs();
          renderList();
        }
      },
      setValue(val) {
        selectedValue = val && allItems.some((item) => item.name === val) ? val : '';
        updateTriggerUI();
        if (isOpen) renderList();
      },
      getValue() {
        return selectedValue;
      },
      setInvalid(invalid) {
        trigger.classList.toggle('is-invalid', Boolean(invalid));
      },
      focus() {
        trigger.focus();
      },
      close,
    };
  }

  window.BarrioPicker = { create: createBarrioPicker };
})();
