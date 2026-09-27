const jisdorKursState = {
  dari: '', sampai: '', page: 1, retry: 0, filterOpen: true,
  visible: { jisdorBeli: true, jual: true, beli: true, tengah: true },
};
let jisdorKursLastChart = [];

const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BULAN_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const JISDOR_KURS_SERIES = [
  { key: 'jisdorBeli', label: 'Kurs Jisdor', color: '#2a78d6' },
  { key: 'jual', label: 'Kurs Jual', color: '#eb6834' },
  { key: 'beli', label: 'Kurs Beli', color: '#1baf7a' },
  { key: 'tengah', label: 'Kurs Tengah', color: '#eda100' },
];

// Rebuilt to match the container's actual pixel width on every render, so the
// viewBox maps 1:1 to rendered pixels — a mismatched viewBox scaled by CSS
// width:100% is what stretched the axis text horizontally before.
let BIKURS_CHART_W = 900;
const BIKURS_CHART_H = 260;
const BIKURS_CHART_PAD_L = 68;
const BIKURS_CHART_PAD_R = 20;
const BIKURS_CHART_PAD_T = 16;
const BIKURS_CHART_PAD_B = 28;

function biKursFormatIndoDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${BULAN_ID[m - 1]} ${y}`;
}

function biKursShortDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${BULAN_ID_SHORT[m - 1]}`;
}

function biKursFormatRupiah(value) {
  if (value === null || value === undefined) return '-';
  const n = Number(value);
  if (!Number.isFinite(n)) return '-';
  const [intPart, decPart] = n.toFixed(2).split('.');
  const withDots = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp${withDots},${decPart}`;
}

function biKursFormatAxisNumber(value) {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function jisdorKursFilterHtml() {
  const s = jisdorKursState;
  return `
    <div class="doc-card bikurs-filter">
      <div class="bikurs-filter-head" onclick="jisdorKursToggleFilter()">
        <span>Filter Tanggal</span>
        <span class="nav-chevron ${s.filterOpen ? 'open' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg></span>
      </div>
      <div class="bikurs-filter-body ${s.filterOpen ? 'open' : ''}" id="bikursFilterBody">
        <label>Dari <input type="text" id="bikursDari" placeholder="dd-MM-yyyy" maxlength="10" readonly value="${s.dari ? pcFormatDate(s.dari) : ''}" onclick="jkOpenDatePicker(this)"></label>
        <label>Sampai <input type="text" id="bikursSampai" placeholder="dd-MM-yyyy" maxlength="10" readonly value="${s.sampai ? pcFormatDate(s.sampai) : ''}" onclick="jkOpenDatePicker(this)"></label>
        <label><span class="bikurs-filter-spacer">Dari</span><button class="btn btn-outline btn-icon" onclick="jisdorKursSearch()">Cari</button></label>
        <label><span class="bikurs-filter-spacer">Dari</span><button type="button" class="btn btn-outline" onclick="jisdorKursResetRange()">15 Hari Terakhir</button></label>
      </div>
    </div>
  `;
}

function jisdorKursToggleFilter() {
  jisdorKursState.filterOpen = !jisdorKursState.filterOpen;
  document.getElementById('bikursFilterBody')?.classList.toggle('open');
}

function jisdorKursSearch() {
  jisdorKursState.dari = pcParseDate(document.getElementById('bikursDari').value) || '';
  jisdorKursState.sampai = pcParseDate(document.getElementById('bikursSampai').value) || '';
  jisdorKursState.page = 1;
  jisdorKursState.retry = 0;
  jisdorKursLoad();
}

function jisdorKursResetRange() {
  jisdorKursState.dari = '';
  jisdorKursState.sampai = '';
  jisdorKursState.page = 1;
  jisdorKursState.retry = 0;
  jisdorKursLoad();
}

let jkDatePickerState = null;

function jkOpenDatePicker(inputEl) {
  jkCloseDatePicker();
  const current = pcParseDate(inputEl.value);
  let viewDate;
  let selectedDate = null;
  if (current) {
    const [y, m, d] = current.split('-').map(Number);
    selectedDate = new Date(y, m - 1, d);
    viewDate = new Date(y, m - 1, 1);
  } else {
    const today = new Date();
    viewDate = new Date(today.getFullYear(), today.getMonth(), 1);
  }
  jkDatePickerState = { inputEl, viewDate, selectedDate };

  const popup = document.createElement('div');
  popup.className = 'pc-datepicker';
  popup.id = 'jkDatePicker';
  document.body.appendChild(popup);
  jkPositionDatePicker();
  jkRenderDatePicker();

  setTimeout(() => document.addEventListener('mousedown', jkDatePickerOutsideHandler), 0);
  document.addEventListener('keydown', jkDatePickerEscHandler);
  window.addEventListener('scroll', jkPositionDatePicker, true);
  window.addEventListener('resize', jkPositionDatePicker);
}

function jkPositionDatePicker() {
  const popup = document.getElementById('jkDatePicker');
  if (!popup || !jkDatePickerState) return;
  const rect = jkDatePickerState.inputEl.getBoundingClientRect();
  popup.style.top = `${rect.bottom + window.scrollY + 6}px`;
  popup.style.left = `${rect.left + window.scrollX}px`;
}

function jkDatePickerOutsideHandler(e) {
  const popup = document.getElementById('jkDatePicker');
  if (popup && !popup.contains(e.target) && e.target !== jkDatePickerState?.inputEl) {
    jkCloseDatePicker();
  }
}

function jkDatePickerEscHandler(e) {
  if (e.key === 'Escape') jkCloseDatePicker();
}

function jkCloseDatePicker() {
  document.getElementById('jkDatePicker')?.remove();
  document.removeEventListener('mousedown', jkDatePickerOutsideHandler);
  document.removeEventListener('keydown', jkDatePickerEscHandler);
  window.removeEventListener('scroll', jkPositionDatePicker, true);
  window.removeEventListener('resize', jkPositionDatePicker);
  jkDatePickerState = null;
}

function jkRenderDatePicker() {
  const popup = document.getElementById('jkDatePicker');
  if (!popup || !jkDatePickerState) return;
  const { viewDate, selectedDate } = jkDatePickerState;
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayYear = today.getFullYear();

  const yearOptions = [];
  for (let y = todayYear - 15; y <= todayYear + 10; y++) yearOptions.push(y);

  const startDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells = [];
  for (let i = 0; i < startDay; i++) {
    cells.push({ day: daysInPrevMonth - startDay + 1 + i, muted: true, month: month - 1 });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, muted: false, month });
  }
  let trailing = 1;
  while (cells.length < 42) {
    cells.push({ day: trailing++, muted: true, month: month + 1 });
  }

  const cellsHtml = cells.map(c => {
    const cellDate = new Date(year, c.month, c.day);
    const isSelected = selectedDate
      && cellDate.getFullYear() === selectedDate.getFullYear()
      && cellDate.getMonth() === selectedDate.getMonth()
      && cellDate.getDate() === selectedDate.getDate();
    const cls = ['pc-dp-day'];
    if (c.muted) cls.push('muted');
    if (isSelected) cls.push('selected');
    const attrs = `data-y="${cellDate.getFullYear()}" data-m="${cellDate.getMonth()}" data-d="${cellDate.getDate()}" onclick="jkDatePickerSelectDay(this)"`;
    return `<button type="button" class="${cls.join(' ')}" ${attrs}>${c.day}</button>`;
  }).join('');

  popup.innerHTML = `
    <div class="pc-dp-header">
      <select class="pc-dp-select" data-no-search-select onchange="jkDatePickerMonthChange(this)">
        ${PC_MONTH_NAMES.map((m, i) => {
          const disabled = false;
          return `<option value="${i}" ${i === month ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${m}</option>`;
        }).join('')}
      </select>
      <select class="pc-dp-select" data-no-search-select onchange="jkDatePickerYearChange(this)">
        ${yearOptions.map(y => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}
      </select>
      <button type="button" class="pc-dp-nav" onclick="jkDatePickerShiftMonth(-1)" title="Sebelumnya" ${year === yearOptions[0] && month === 0 ? 'disabled' : ''}>&lsaquo;</button>
      <button type="button" class="pc-dp-nav" onclick="jkDatePickerShiftMonth(1)" title="Berikutnya" ${year === yearOptions[yearOptions.length - 1] && month === 11 ? 'disabled' : ''}>&rsaquo;</button>
    </div>
    <div class="pc-dp-weekdays">${PC_WEEKDAY_NAMES.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="pc-dp-grid">${cellsHtml}</div>
    <div class="pc-dp-footer">
      <button type="button" class="btn btn-outline" onclick="jkCloseDatePicker()">Batal</button>
      <button type="button" class="btn btn-simpan" onclick="jkDatePickerApply()">Terapkan</button>
    </div>
  `;
}

function jkDatePickerMonthChange(sel) {
  jkDatePickerState.viewDate = new Date(jkDatePickerState.viewDate.getFullYear(), Number(sel.value), 1);
  jkRenderDatePicker();
}

function jkDatePickerYearChange(sel) {
  jkDatePickerState.viewDate = new Date(Number(sel.value), jkDatePickerState.viewDate.getMonth(), 1);
  jkRenderDatePicker();
}

function jkDatePickerShiftMonth(delta) {
  const v = jkDatePickerState.viewDate;
  const next = new Date(v.getFullYear(), v.getMonth() + delta, 1);
  const today = new Date();
  const ceil = new Date(today.getFullYear() + 10, 11, 1);
  jkDatePickerState.viewDate = next > ceil ? ceil : next;
  jkRenderDatePicker();
}

function jkDatePickerSelectDay(btn) {
  const y = Number(btn.dataset.y), m = Number(btn.dataset.m), d = Number(btn.dataset.d);
  jkDatePickerState.selectedDate = new Date(y, m, d);
  jkDatePickerState.viewDate = new Date(y, m, 1);
  jkRenderDatePicker();
}

function jkDatePickerApply() {
  const { inputEl, selectedDate } = jkDatePickerState;
  if (selectedDate) {
    const dd = String(selectedDate.getDate()).padStart(2, '0');
    const mm = String(selectedDate.getMonth() + 1).padStart(2, '0');
    const yyyy = selectedDate.getFullYear();
    inputEl.value = `${dd}-${mm}-${yyyy}`;
  }
  jkCloseDatePicker();
}

function jisdorKursGoToPage(page) {
  jisdorKursState.page = page;
  jisdorKursLoad();
}

function jisdorKursPagerHtml(data) {
  const { page, totalPages, totalRows } = data;
  if (!totalPages || totalRows === 0) return '';
  const windowSize = 5;
  let start = Math.max(1, page - Math.floor(windowSize / 2));
  let end = Math.min(totalPages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const numbers = [];
  for (let p = start; p <= end; p++) {
    numbers.push(`<button class="${p === page ? 'active' : ''}" onclick="jisdorKursGoToPage(${p})">${p}</button>`);
  }
  return `
    <div class="bo-pagination">
      <div class="bo-pagination-left">Total ${totalRows} entri, halaman ${page} dari ${totalPages}</div>
      <div class="bo-pagination-nav">
        <button ${page === 1 ? 'disabled' : ''} onclick="jisdorKursGoToPage(1)">«</button>
        <button ${page === 1 ? 'disabled' : ''} onclick="jisdorKursGoToPage(${page - 1})">‹</button>
        ${numbers.join('')}
        <button ${page === totalPages ? 'disabled' : ''} onclick="jisdorKursGoToPage(${page + 1})">›</button>
        <button ${page === totalPages ? 'disabled' : ''} onclick="jisdorKursGoToPage(${totalPages})">»</button>
      </div>
    </div>
  `;
}

function jisdorKursRowHtml(row) {
  return `<tr><td>${biKursFormatIndoDate(row.tanggal)}</td><td>${biKursFormatRupiah(row.jisdorBeli)}</td><td>${biKursFormatRupiah(row.jual)}</td><td>${biKursFormatRupiah(row.beli)}</td><td>${biKursFormatRupiah(row.tengah)}</td></tr>`;
}

function jisdorKursTableHtml(data) {
  const colCount = 5;
  const headCells = '<th>Tanggal</th><th>Kurs Jisdor</th><th>Kurs Jual</th><th>Kurs Beli</th><th>Kurs Tengah</th>';

  let bodyHtml;
  if (data.shouldAutoReload) {
    bodyHtml = `<tr><td colspan="${colCount}" style="text-align:center;padding:24px;">Memuat…</td></tr>`;
  } else if (data.fetchFailed && data.rows.length === 0) {
    bodyHtml = `<tr><td colspan="${colCount}" style="text-align:center;padding:24px;">Gagal memuat data. <a href="#" onclick="jisdorKursRetry(); return false;">Coba lagi</a></td></tr>`;
  } else if (data.rows.length === 0) {
    bodyHtml = `<tr><td colspan="${colCount}" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`;
  } else {
    bodyHtml = data.rows.map(r => jisdorKursRowHtml(r)).join('');
  }

  const staleBanner = data.usingStaleData
    ? `<div class="bikurs-warning">BI server tidak dapat dijangkau, menampilkan data tersimpan — <a href="#" onclick="jisdorKursRetry(); return false;">muat ulang</a></div>`
    : '';

  const showPager = !data.shouldAutoReload && (!data.fetchFailed || data.usingStaleData) && data.totalRows > 0;

  return `
    ${staleBanner}
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead><tr>${headCells}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
      ${showPager ? jisdorKursPagerHtml(data) : ''}
    </div>
  `;
}

/* ---------------- trend chart ---------------- */

function jisdorKursLegendHtml() {
  return JISDOR_KURS_SERIES.map(s => {
    const off = !jisdorKursState.visible[s.key];
    return `
      <button type="button" class="bikurs-legend-item ${off ? 'off' : ''}" onclick="jisdorKursToggleSeries('${s.key}')">
        <span class="bikurs-legend-swatch" style="background:${off ? '#c3c2b7' : s.color}"></span>${s.label}
      </button>
    `;
  }).join('');
}

function jisdorKursChartCardHtml() {
  return `
    <div class="doc-card bikurs-chart-card">
      <div class="bikurs-chart-head">
        <span>Tren Kurs</span>
        <div class="bikurs-chart-legend" id="bikursChartLegend">${jisdorKursLegendHtml()}</div>
      </div>
      <div class="bikurs-chart-wrap" id="bikursChartWrap">
        <div class="placeholder-box">Memuat…</div>
      </div>
    </div>
  `;
}

function jisdorKursToggleSeries(key) {
  jisdorKursState.visible[key] = !jisdorKursState.visible[key];
  const legendEl = document.getElementById('bikursChartLegend');
  if (legendEl) legendEl.innerHTML = jisdorKursLegendHtml();
  jisdorKursRenderChart(jisdorKursLastChart);
}

function jisdorKursChartScale(rows, seriesList) {
  const values = [];
  rows.forEach(r => seriesList.forEach(s => {
    const v = r[s.key];
    if (v !== null && v !== undefined && Number.isFinite(Number(v))) values.push(Number(v));
  }));
  if (!values.length) return null;
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.08;
  return { min: min - pad, max: max + pad };
}

function jisdorKursChartX(i, n) {
  const usable = BIKURS_CHART_W - BIKURS_CHART_PAD_L - BIKURS_CHART_PAD_R;
  if (n <= 1) return BIKURS_CHART_PAD_L + usable / 2;
  return BIKURS_CHART_PAD_L + (i * usable) / (n - 1);
}

function jisdorKursChartY(value, scale) {
  const usable = BIKURS_CHART_H - BIKURS_CHART_PAD_T - BIKURS_CHART_PAD_B;
  return BIKURS_CHART_PAD_T + ((scale.max - value) * usable) / (scale.max - scale.min);
}

function jisdorKursSeriesPath(rows, key, scale) {
  let d = '';
  let open = false;
  rows.forEach((row, i) => {
    const raw = row[key];
    const v = (raw === null || raw === undefined) ? NaN : Number(raw);
    if (!Number.isFinite(v)) { open = false; return; }
    const x = jisdorKursChartX(i, rows.length).toFixed(1);
    const y = jisdorKursChartY(v, scale).toFixed(1);
    d += `${open ? ' L ' : ' M '}${x} ${y}`;
    open = true;
  });
  return d.trim();
}

function jisdorKursSeriesLastPoint(rows, key) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const v = rows[i][key];
    if (v !== null && v !== undefined && Number.isFinite(Number(v))) return { index: i, value: Number(v) };
  }
  return null;
}

function jisdorKursChartSvg(rows) {
  const visibleSeries = JISDOR_KURS_SERIES.filter(s => jisdorKursState.visible[s.key]);
  const scale = jisdorKursChartScale(rows, visibleSeries);
  if (!rows.length) return '<div class="placeholder-box">Tidak ada data untuk grafik</div>';
  if (!scale) return '<div class="placeholder-box">Tidak ada garis yang ditampilkan — pilih minimal satu seri di legenda</div>';

  const n = rows.length;
  const usableH = BIKURS_CHART_H - BIKURS_CHART_PAD_T - BIKURS_CHART_PAD_B;

  const gridLines = [0, 1 / 3, 2 / 3, 1].map(t => {
    const value = scale.max - t * (scale.max - scale.min);
    const y = (BIKURS_CHART_PAD_T + t * usableH).toFixed(1);
    return `<line x1="${BIKURS_CHART_PAD_L}" y1="${y}" x2="${BIKURS_CHART_W - BIKURS_CHART_PAD_R}" y2="${y}" class="bikurs-chart-grid"/>` +
      `<text x="${BIKURS_CHART_PAD_L - 8}" y="${(Number(y) + 4).toFixed(1)}" class="bikurs-chart-axis-label" text-anchor="end">${biKursFormatAxisNumber(value)}</text>`;
  }).join('');

  const xTickCount = Math.min(6, n);
  const xIdx = new Set();
  for (let k = 0; k < xTickCount; k++) {
    xIdx.add(n <= 1 ? 0 : Math.round((k * (n - 1)) / (xTickCount - 1)));
  }
  const xLabels = [...xIdx].map(i => {
    const x = jisdorKursChartX(i, n).toFixed(1);
    return `<text x="${x}" y="${BIKURS_CHART_H - 8}" class="bikurs-chart-axis-label" text-anchor="middle">${biKursShortDate(rows[i].tanggal)}</text>`;
  }).join('');

  const seriesEls = visibleSeries.map(s => {
    const d = jisdorKursSeriesPath(rows, s.key, scale);
    if (!d) return '';
    const last = jisdorKursSeriesLastPoint(rows, s.key);
    const dot = last
      ? `<circle cx="${jisdorKursChartX(last.index, n).toFixed(1)}" cy="${jisdorKursChartY(last.value, scale).toFixed(1)}" r="4" fill="${s.color}" stroke="#fff" stroke-width="2"/>`
      : '';
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dot}`;
  }).join('');

  return `
    <svg class="bikurs-chart-svg" id="bikursChartSvg" width="${BIKURS_CHART_W}" height="${BIKURS_CHART_H}" viewBox="0 0 ${BIKURS_CHART_W} ${BIKURS_CHART_H}">
      ${gridLines}
      <line x1="${BIKURS_CHART_PAD_L}" y1="${BIKURS_CHART_H - BIKURS_CHART_PAD_B}" x2="${BIKURS_CHART_W - BIKURS_CHART_PAD_R}" y2="${BIKURS_CHART_H - BIKURS_CHART_PAD_B}" class="bikurs-chart-axis"/>
      ${seriesEls}
      ${xLabels}
      <line id="bikursCrosshair" x1="0" y1="${BIKURS_CHART_PAD_T}" x2="0" y2="${BIKURS_CHART_H - BIKURS_CHART_PAD_B}" class="bikurs-chart-crosshair" style="opacity:0" pointer-events="none"/>
      <rect id="bikursChartHit" x="${BIKURS_CHART_PAD_L}" y="${BIKURS_CHART_PAD_T}" width="${BIKURS_CHART_W - BIKURS_CHART_PAD_L - BIKURS_CHART_PAD_R}" height="${usableH}" fill="#000" fill-opacity="0" style="pointer-events:all;cursor:crosshair;"/>
    </svg>
    <div class="bikurs-chart-tooltip" id="bikursChartTooltip" style="display:none;"></div>
  `;
}

function jisdorKursAttachChartEvents(rows) {
  const svg = document.getElementById('bikursChartSvg');
  const hit = document.getElementById('bikursChartHit');
  const crosshair = document.getElementById('bikursCrosshair');
  const tooltip = document.getElementById('bikursChartTooltip');
  const wrap = document.getElementById('bikursChartWrap');
  if (!svg || !hit || !crosshair || !tooltip || !wrap || !rows.length) return;

  const n = rows.length;
  const usable = BIKURS_CHART_W - BIKURS_CHART_PAD_L - BIKURS_CHART_PAD_R;

  function indexFromClientX(clientX) {
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * BIKURS_CHART_W;
    if (n <= 1) return 0;
    const frac = (svgX - BIKURS_CHART_PAD_L) / usable;
    return Math.min(n - 1, Math.max(0, Math.round(frac * (n - 1))));
  }

  function showAt(idx, clientX, clientY) {
    const row = rows[idx];
    const x = jisdorKursChartX(idx, n).toFixed(1);
    crosshair.setAttribute('x1', x);
    crosshair.setAttribute('x2', x);
    crosshair.style.opacity = '1';

    tooltip.innerHTML = '';
    const dateEl = document.createElement('div');
    dateEl.className = 'bikurs-chart-tooltip-date';
    dateEl.textContent = biKursFormatIndoDate(row.tanggal);
    tooltip.appendChild(dateEl);

    JISDOR_KURS_SERIES.forEach(s => {
      const line = document.createElement('div');
      line.className = 'bikurs-chart-tooltip-row';
      const key = document.createElement('span');
      key.className = 'bikurs-chart-tooltip-key';
      key.style.background = s.color;
      const label = document.createElement('span');
      label.className = 'bikurs-chart-tooltip-label';
      label.textContent = s.label;
      const val = document.createElement('span');
      val.className = 'bikurs-chart-tooltip-value';
      val.textContent = biKursFormatRupiah(row[s.key]);
      line.append(key, label, val);
      tooltip.appendChild(line);
    });

    tooltip.style.display = 'block';
    const wrapRect = wrap.getBoundingClientRect();
    const tw = tooltip.offsetWidth || 170;
    let left = clientX - wrapRect.left + 14;
    if (left + tw > wrapRect.width - 8) left = clientX - wrapRect.left - tw - 14;
    let top = clientY - wrapRect.top - 10;
    if (top < 0) top = 8;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function hide() {
    crosshair.style.opacity = '0';
    tooltip.style.display = 'none';
  }

  hit.addEventListener('pointermove', e => showAt(indexFromClientX(e.clientX), e.clientX, e.clientY));
  hit.addEventListener('pointerleave', hide);
}

function jisdorKursRenderChart(rows) {
  jisdorKursLastChart = rows;
  const chartWrap = document.getElementById('bikursChartWrap');
  if (!chartWrap) return;
  const measuredWidth = chartWrap.clientWidth;
  BIKURS_CHART_W = measuredWidth > 0 ? measuredWidth : 900;
  chartWrap.innerHTML = jisdorKursChartSvg(rows);
  jisdorKursAttachChartEvents(rows);
}

let jisdorKursResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(jisdorKursResizeTimer);
  jisdorKursResizeTimer = setTimeout(() => {
    if (document.getElementById('bikursChartWrap')) jisdorKursRenderChart(jisdorKursLastChart);
  }, 150);
});

function jisdorKursRetry() {
  jisdorKursState.retry = 0;
  jisdorKursLoad();
}

async function jisdorKursLoad() {
  const s = jisdorKursState;
  const resultEl = document.getElementById('bikursResult');
  if (!resultEl) return;

  const params = new URLSearchParams({ page: s.page, retry: s.retry });
  if (s.dari) params.set('dari', s.dari);
  if (s.sampai) params.set('sampai', s.sampai);

  try {
    const res = await apiFetch(`${window.API_ORIGIN}/api/kurs?${params.toString()}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `API ${res.status}`);

    resultEl.innerHTML = jisdorKursTableHtml(data);
    jisdorKursRenderChart(data.chart || []);

    if (data.shouldAutoReload) {
      setTimeout(() => {
        jisdorKursState.retry = data.retry + 1;
        jisdorKursLoad();
      }, 2000);
    }
  } catch (err) {
    if (err.message === 'unauthorized') return;
    resultEl.innerHTML = `<div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function renderJisdorKurs(contentEl) {
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Jisdor &amp; Kurs</h1>
      <div class="breadcrumb">${utilitasCrumbHtml()} <span class="current">/ Jisdor &amp; Kurs</span></div>
    </div>
    ${jisdorKursFilterHtml()}
    ${jisdorKursChartCardHtml()}
    <div id="bikursResult"><div class="placeholder-box">Memuat…</div></div>
  `;
  jisdorKursLoad();
}
