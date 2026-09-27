// Auto-enhances every <select> into the standard PDP dropdown: text trigger
// showing current value, panel below, search bar when options.length >= 5.
// Original <select> stays in the DOM (hidden) so existing onchange/.value
// code keeps working unmodified.
//
// <select multiple> gets the same trigger + panel, but the panel is a checklist
// that stays open while ticking; read the result from select.selectedOptions.
// data-noun="Shipper" words the trigger ("Semua Shipper" / "3 Shipper dipilih" /
// "Tidak ada Shipper dipilih"); a single pick shows that option's own label.
(function () {
  const ENHANCED_ATTR = 'data-ss-enhanced';

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function realOptions(select) {
    return Array.from(select.options).filter(o => o.value !== '');
  }

  function closeAllPanels(except) {
    document.querySelectorAll('.pdp-ss-panel.open').forEach(p => {
      if (p !== except && p._ssClose) p._ssClose();
    });
  }

  function buildItemsHtml(select, query) {
    const opts = realOptions(select).filter(o => !query || o.textContent.trim().toLowerCase().includes(query));
    if (!opts.length) return '<div class="pdp-ss-empty">Tidak ditemukan</div>';
    return opts.map(o => `<div class="pdp-ss-item${o.value === select.value ? ' selected' : ''}" data-value="${escapeHtml(o.value)}">${escapeHtml(o.textContent.trim())}</div>`).join('');
  }

  function buildMultiItemsHtml(select, query) {
    const opts = realOptions(select).filter(o => !query || o.textContent.trim().toLowerCase().includes(query));
    if (!opts.length) return '<div class="pdp-ss-empty">Tidak ditemukan</div>';
    return opts.map(o => `<div class="pdp-ss-item${o.selected ? ' selected' : ''}" data-value="${escapeHtml(o.value)}"><span class="pdp-ss-check"></span>${escapeHtml(o.textContent.trim())}</div>`).join('');
  }

  function multiTriggerText(select) {
    const noun = select.dataset.noun || 'item';
    const opts = realOptions(select);
    const picked = opts.filter(o => o.selected);
    if (!opts.length || picked.length === 0) return `Tidak ada ${noun} dipilih`;
    if (picked.length === opts.length) return `Semua ${noun}`;
    if (picked.length === 1) return picked[0].textContent.trim();
    return `${picked.length} ${noun} dipilih`;
  }

  function enhanceMulti(select) {
    select.setAttribute(ENHANCED_ATTR, '1');

    const wrap = document.createElement('div');
    wrap.className = 'pdp-ss-wrap';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'pdp-ss-trigger ' + select.className;

    const showSearch = realOptions(select).length >= 5;
    const panel = document.createElement('div');
    panel.className = 'pdp-ss-panel pdp-ss-multi';
    panel.innerHTML = (showSearch
      ? `<input type="text" class="pdp-ss-search" placeholder="${escapeHtml(select.dataset.searchPlaceholder || 'Cari...')}" autocomplete="off">`
      : '')
      + '<div class="pdp-ss-actions"><button type="button" data-act="all">Pilih semua</button><button type="button" data-act="none">Kosongkan</button></div>'
      + '<div class="pdp-ss-list"></div>';

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add('pdp-ss-native');
    wrap.appendChild(trigger);
    wrap.appendChild(panel);

    const list = panel.querySelector('.pdp-ss-list');
    const search = panel.querySelector('.pdp-ss-search');

    function refreshTrigger() {
      trigger.textContent = multiTriggerText(select);
      trigger.classList.toggle('pdp-ss-disabled', select.disabled);
    }

    function renderList() {
      list.innerHTML = buildMultiItemsHtml(select, search ? search.value.trim().toLowerCase() : '');
    }

    function positionPanel() {
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
      panel.style.left = rect.left + 'px';
      panel.style.width = rect.width + 'px';
      if (openUp) {
        panel.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
        panel.style.top = 'auto';
        list.style.maxHeight = Math.max(80, Math.min(260, spaceAbove - 100)) + 'px';
      } else {
        panel.style.top = (rect.bottom + 4) + 'px';
        panel.style.bottom = 'auto';
        list.style.maxHeight = Math.max(80, Math.min(260, spaceBelow - 100)) + 'px';
      }
    }

    function onViewportChange() { positionPanel(); }

    function openPanel() {
      if (select.disabled) return;
      closeAllPanels(panel);
      panel.classList.add('open');
      if (search) search.value = '';
      renderList();
      positionPanel();
      window.addEventListener('scroll', onViewportChange, true);
      window.addEventListener('resize', onViewportChange);
      if (search) search.focus();
    }

    function closePanel() {
      panel.classList.remove('open');
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    }
    panel._ssClose = closePanel;

    function emitChange() {
      refreshTrigger();
      renderList();
      select.dispatchEvent(new Event('change', { bubbles: true }));
      select.dispatchEvent(new Event('input', { bubbles: true }));
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.contains('open') ? closePanel() : openPanel();
    });

    // Panel clicks must not reach the document-level closer, or ticking would close it.
    panel.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = e.target.closest('[data-act]');
      if (act) {
        realOptions(select).forEach(o => { o.selected = act.dataset.act === 'all'; });
        return emitChange();
      }
      const item = e.target.closest('.pdp-ss-item');
      if (!item) return;
      const opt = realOptions(select).find(o => o.value === item.dataset.value);
      if (!opt) return;
      opt.selected = !opt.selected;
      emitChange();
    });

    if (search) search.addEventListener('input', renderList);

    new MutationObserver(refreshTrigger).observe(select, { attributes: true, attributeFilter: ['disabled'] });
    // Lets outside code that sets option.selected and dispatches 'change' refresh the trigger.
    select.addEventListener('change', refreshTrigger);

    refreshTrigger();
  }

  function enhance(select) {
    if (select.hasAttribute(ENHANCED_ATTR) || select.dataset.noSearchSelect != null) return;
    if (select.multiple) return enhanceMulti(select);
    select.setAttribute(ENHANCED_ATTR, '1');

    const wrap = document.createElement('div');
    wrap.className = 'pdp-ss-wrap';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'pdp-ss-trigger ' + select.className;

    const showSearch = realOptions(select).length >= 5;
    const panel = document.createElement('div');
    panel.className = 'pdp-ss-panel';
    panel.innerHTML = (showSearch
      ? `<input type="text" class="pdp-ss-search" placeholder="${escapeHtml(select.dataset.searchPlaceholder || 'Cari...')}" autocomplete="off">`
      : '') + '<div class="pdp-ss-list"></div>';

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add('pdp-ss-native');
    wrap.appendChild(trigger);
    wrap.appendChild(panel);

    const list = panel.querySelector('.pdp-ss-list');
    const search = panel.querySelector('.pdp-ss-search');

    function refreshTrigger() {
      const opt = select.options[select.selectedIndex];
      const text = opt ? opt.textContent.trim() : '';
      trigger.textContent = text || select.dataset.placeholder || 'Pilih...';
      trigger.classList.toggle('placeholder', !text);
      trigger.classList.toggle('pdp-ss-disabled', select.disabled);
    }

    function positionPanel() {
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
      panel.style.left = rect.left + 'px';
      panel.style.width = rect.width + 'px';
      if (openUp) {
        panel.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
        panel.style.top = 'auto';
        list.style.maxHeight = Math.max(80, Math.min(260, spaceAbove - 60)) + 'px';
      } else {
        panel.style.top = (rect.bottom + 4) + 'px';
        panel.style.bottom = 'auto';
        list.style.maxHeight = Math.max(80, Math.min(260, spaceBelow - 60)) + 'px';
      }
    }

    function onViewportChange() { positionPanel(); }

    function openPanel() {
      if (select.disabled) return;
      closeAllPanels(panel);
      panel.classList.add('open');
      list.innerHTML = buildItemsHtml(select, '');
      positionPanel();
      window.addEventListener('scroll', onViewportChange, true);
      window.addEventListener('resize', onViewportChange);
      if (search) { search.value = ''; search.focus(); }
    }

    function closePanel() {
      panel.classList.remove('open');
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    }
    panel._ssClose = closePanel;

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.contains('open') ? closePanel() : openPanel();
    });

    panel.addEventListener('click', (e) => {
      const item = e.target.closest('.pdp-ss-item');
      if (!item) return;
      select.value = item.dataset.value;
      refreshTrigger();
      closePanel();
      select.dispatchEvent(new Event('change', { bubbles: true }));
      select.dispatchEvent(new Event('input', { bubbles: true }));
    });

    if (search) {
      search.addEventListener('input', () => {
        list.innerHTML = buildItemsHtml(select, search.value.trim().toLowerCase());
      });
      search.addEventListener('click', (e) => e.stopPropagation());
    }

    new MutationObserver(refreshTrigger).observe(select, { attributes: true, attributeFilter: ['disabled'] });

    refreshTrigger();
  }

  function scan(root) {
    (root || document).querySelectorAll('select:not([data-ss-enhanced])').forEach(enhance);
  }

  document.addEventListener('click', () => closeAllPanels());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAllPanels(); });

  new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach(n => {
        if (n.nodeType !== 1) return;
        if (n.matches && n.matches('select')) enhance(n);
        if (n.querySelectorAll) scan(n);
      });
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scan());
  } else {
    scan();
  }
})();
