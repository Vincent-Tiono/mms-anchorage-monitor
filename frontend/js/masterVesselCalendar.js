const MVC_API = window.API_ORIGIN + '/api/booking-order/master-list';
let MVC_DATA = [];
let MVC_FILTERED = [];
let MVC_CAL_STATE = { mode: 'month', anchor: new Date() };

// Groups by customer + book number (book_number is only unique per customer, unlike the
// single-customer booking-order calendar this view is modeled on).
function mvcGroupKey(row) {
  return `${row.customerId}::${row.bookNumber}`;
}

function mvcFindRow(customerId, bookNumber) {
  return MVC_FILTERED.find(r => r.customerId === customerId && r.bookNumber === bookNumber);
}

function mvcSpansForRows(rows) {
  const spans = [];
  rows.forEach(row => {
    let vStart = boCalParseToDate(row.eta);
    let vEnd = boCalParseToDate(boRowDetail(row).etd);
    if (!vStart) vStart = vEnd;
    if (!vEnd) vEnd = vStart;
    if (vStart && vEnd) {
      if (vStart > vEnd) { const t = vStart; vStart = vEnd; vEnd = t; }
      spans.push({ type: 'vessel', start: vStart, end: vEnd, row });
    }
    const barges = boRowReview(row).barges || [];
    barges.forEach((b, i) => {
      let start = boCalParseToDate(b.date);
      let end = boCalParseToDate(b.eta);
      if (!start && !end) return;
      if (!start) start = end;
      if (!end) end = start;
      if (start > end) { const t = start; start = end; end = t; }
      spans.push({ type: 'barge', start, end, row, barge: b, bargeIndex: i });
    });
  });
  return spans;
}

function mvcCalHeaderHtml() {
  const label = MVC_CAL_STATE.mode === 'month'
    ? `${PC_MONTH_NAMES[MVC_CAL_STATE.anchor.getMonth()]} ${MVC_CAL_STATE.anchor.getFullYear()}`
    : boCalWeekRangeLabel(MVC_CAL_STATE.anchor);
  return `
    <div class="bo-cal-header">
      <div class="bo-cal-nav">
        <button type="button" class="pc-dp-nav bo-cal-nav-btn" onclick="mvcCalNav(-1)">&lsaquo;</button>
        <span class="bo-cal-label">${label}</span>
        <button type="button" class="pc-dp-nav bo-cal-nav-btn" onclick="mvcCalNav(1)">&rsaquo;</button>
        <button type="button" class="btn btn-outline btn-icon bo-cal-today-btn" onclick="mvcCalToday()">Hari Ini</button>
      </div>
      <div class="bo-cal-mode-switch">
        <button type="button" class="bo-cal-mode-btn ${MVC_CAL_STATE.mode === 'month' ? 'active' : ''}" onclick="mvcCalSetMode('month')">Bulan</button>
        <button type="button" class="bo-cal-mode-btn ${MVC_CAL_STATE.mode === 'week' ? 'active' : ''}" onclick="mvcCalSetMode('week')">Minggu</button>
      </div>
    </div>
  `;
}

function mvcCalBarHtml(placed) {
  const { span, colStart, colEnd, lane, continuesBefore, continuesAfter } = placed;
  const left = `calc(${colStart} / 7 * 100%)`;
  const width = `calc(${colEnd - colStart + 1} / 7 * 100% - 4px)`;
  const top = `${BO_CAL_DAYNUM_H + lane * (BO_CAL_BAR_H + BO_CAL_BAR_GAP)}px`;
  const color = boCalGroupColor(mvcGroupKey(span.row));
  const colorStyle = span.type === 'vessel'
    ? `background:${color};color:#fff;`
    : `background:${boCalHexToRgba(color, 0.18)};color:${color};`;
  const style = `left:${left};width:${width};top:${top};${colorStyle}`;
  const custId = span.row.customerId;
  const bookNum = pcEscapeHtml(span.row.bookNumber).replace(/'/g, "\\'");
  if (span.type === 'vessel') {
    const etd = boRowDetail(span.row).etd;
    const vLabel = `${continuesBefore ? '← ' : ''}${pcEscapeHtml(span.row.vessel)} · ${pcEscapeHtml(span.row.customerName)}${continuesAfter ? ' →' : ''}`;
    return `<button type="button" class="bo-cal-bar" style="${style}" title="${pcEscapeHtml(span.row.vessel)} · ${pcEscapeHtml(span.row.customerName)} · ${pcEscapeHtml(span.row.bookNumber)}: ${pcEscapeHtml(span.row.eta || '')} → ${pcEscapeHtml(etd || '')}" onclick="mvcCalOpenPopover(event,'vessel',${custId},'${bookNum}')">${vLabel}</button>`;
  }
  const b = span.barge;
  const label = `${continuesBefore ? '← ' : ''}⛴ ${pcEscapeHtml(b.barge)}${continuesAfter ? ' →' : ''}`;
  return `<button type="button" class="bo-cal-bar" style="${style}" title="${pcEscapeHtml(b.barge)} (${pcEscapeHtml(span.row.vessel)} · ${pcEscapeHtml(span.row.customerName)}): ${pcEscapeHtml(b.date || '')} → ${pcEscapeHtml(b.eta || '')}" onclick="mvcCalOpenPopover(event,'barge',${custId},'${bookNum}',${span.bargeIndex})">${label}</button>`;
}

function mvcCalWeekRowHtml(weekStart, spans, currentMonth) {
  const weekEnd = boCalAddDays(weekStart, 6);
  const todayKey = boCalKey(new Date());

  const overlapping = spans.filter(s => s.end >= weekStart && s.start <= weekEnd);
  const groupStart = new Map();
  overlapping.forEach(s => {
    const key = mvcGroupKey(s.row);
    const cur = groupStart.get(key);
    if (!cur || s.start < cur) groupStart.set(key, s.start);
  });
  overlapping.sort((a, b) => {
    const ka = mvcGroupKey(a.row), kb = mvcGroupKey(b.row);
    const ga = groupStart.get(ka), gb = groupStart.get(kb);
    if (ga - gb !== 0) return ga - gb;
    if (ka !== kb) return ka < kb ? -1 : 1;
    if (a.type !== b.type) return a.type === 'vessel' ? -1 : 1;
    return a.start - b.start;
  });

  const laneEnds = [];
  const placed = overlapping.map(s => {
    const clipStart = s.start < weekStart ? weekStart : s.start;
    const clipEnd = s.end > weekEnd ? weekEnd : s.end;
    const colStart = clipStart.getDay();
    const colEnd = clipEnd.getDay();
    let lane = laneEnds.findIndex(end => end < colStart);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(colEnd); }
    else laneEnds[lane] = colEnd;
    return { span: s, colStart, colEnd, lane, continuesBefore: s.start < weekStart, continuesAfter: s.end > weekEnd };
  });

  const barsHeight = laneEnds.length * (BO_CAL_BAR_H + BO_CAL_BAR_GAP);
  const cellsHtml = [];
  for (let i = 0; i < 7; i++) {
    const d = boCalAddDays(weekStart, i);
    const key = boCalKey(d);
    const cls = ['bo-cal-day'];
    if (currentMonth != null && d.getMonth() !== currentMonth) cls.push('muted');
    if (key === todayKey) cls.push('today');
    cellsHtml.push(`
      <div class="${cls.join(' ')}">
        <div class="bo-cal-day-num">${d.getDate()}</div>
        <div class="bo-cal-day-spacer" style="height:${barsHeight}px;"></div>
      </div>
    `);
  }

  return `
    <div class="bo-cal-week-row">
      <div class="bo-cal-grid-row">${cellsHtml.join('')}</div>
      <div class="bo-cal-bars-layer">${placed.map(mvcCalBarHtml).join('')}</div>
    </div>
  `;
}

function mvcCalMonthGridHtml(spans) {
  const year = MVC_CAL_STATE.anchor.getFullYear();
  const month = MVC_CAL_STATE.anchor.getMonth();
  const firstWeekStart = boCalWeekStart(new Date(year, month, 1));
  const weeksHtml = [];
  for (let w = 0; w < 6; w++) {
    weeksHtml.push(mvcCalWeekRowHtml(boCalAddDays(firstWeekStart, w * 7), spans, month));
  }
  return `
    <div class="bo-cal-weekdays">${PC_WEEKDAY_NAMES.map(w => `<div>${w}</div>`).join('')}</div>
    ${weeksHtml.join('')}
  `;
}

function mvcCalWeekGridHtml(spans) {
  const weekStart = boCalWeekStart(MVC_CAL_STATE.anchor);
  return `
    <div class="bo-cal-weekdays">${PC_WEEKDAY_NAMES.map((w, i) => `<div>${w} <span class="bo-cal-weekdays-date">${boCalAddDays(weekStart, i).getDate()}</span></div>`).join('')}</div>
    ${mvcCalWeekRowHtml(weekStart, spans, null)}
  `;
}

function mvcCalendarHtml(rows) {
  const spans = mvcSpansForRows(rows);
  const body = MVC_CAL_STATE.mode === 'month' ? mvcCalMonthGridHtml(spans) : mvcCalWeekGridHtml(spans);
  return `
    <div id="mvcViewWrap" class="bo-cal-wrap doc-card">
      ${mvcCalHeaderHtml()}
      ${body}
    </div>
  `;
}

function mvcCalNav(delta) {
  mvcCalClosePopover();
  if (MVC_CAL_STATE.mode === 'month') {
    MVC_CAL_STATE.anchor = new Date(MVC_CAL_STATE.anchor.getFullYear(), MVC_CAL_STATE.anchor.getMonth() + delta, 1);
  } else {
    const d = new Date(MVC_CAL_STATE.anchor);
    d.setDate(d.getDate() + delta * 7);
    MVC_CAL_STATE.anchor = d;
  }
  document.getElementById('mvcViewWrap').outerHTML = mvcCalendarHtml(MVC_FILTERED);
}

function mvcCalToday() {
  mvcCalClosePopover();
  MVC_CAL_STATE.anchor = new Date();
  document.getElementById('mvcViewWrap').outerHTML = mvcCalendarHtml(MVC_FILTERED);
}

function mvcCalSetMode(mode) {
  mvcCalClosePopover();
  MVC_CAL_STATE.mode = mode;
  document.getElementById('mvcViewWrap').outerHTML = mvcCalendarHtml(MVC_FILTERED);
}

function mvcCalVesselPopoverHtml(row) {
  return `
    <div class="bo-cal-popover-title">${pcEscapeHtml(row.vessel)}</div>
    <div class="bo-cal-popover-row"><span>Shipper</span><span>${pcEscapeHtml(row.customerName)}</span></div>
    <div class="bo-cal-popover-row"><span>Nomor Booking</span><span>${pcEscapeHtml(row.bookNumber)}</span></div>
    <div class="bo-cal-popover-row"><span>Status</span>${boStatusPill(row.status)}</div>
    <div class="bo-cal-popover-row"><span>ETA</span><span>${pcEscapeHtml(row.eta || '-')}</span></div>
    <div class="bo-cal-popover-row"><span>ETD</span><span>${pcEscapeHtml(boRowDetail(row).etd || '-')}</span></div>
  `;
}

function mvcCalBargePopoverHtml(row, bargeIndex) {
  const b = (boRowReview(row).barges || [])[bargeIndex];
  if (!b) return `<div class="bo-cal-popover-row">Data tidak ditemukan.</div>`;
  return `
    <div class="bo-cal-popover-title">⛴ ${pcEscapeHtml(b.barge)}</div>
    <div class="bo-cal-popover-row"><span>Kapal</span><span>${pcEscapeHtml(row.vessel)}</span></div>
    <div class="bo-cal-popover-row"><span>Shipper</span><span>${pcEscapeHtml(row.customerName)}</span></div>
    <div class="bo-cal-popover-row"><span>Tugboat</span><span>${pcEscapeHtml(b.tug || '-')}</span></div>
    <div class="bo-cal-popover-row"><span>Cargo Aktual</span><span>${b.aktual || '-'} MT</span></div>
    <div class="bo-cal-popover-row"><span>Departure</span><span>${pcEscapeHtml(b.date || '-')}</span></div>
    <div class="bo-cal-popover-row"><span>ETA</span><span>${pcEscapeHtml(b.eta || '-')}</span></div>
  `;
}

let mvcCalPopoverAnchor = null;

function mvcCalOpenPopover(evt, kind, customerId, bookNumber, bargeIndex) {
  evt.stopPropagation();
  mvcCalClosePopover();
  const row = mvcFindRow(customerId, bookNumber);
  if (!row) return;
  mvcCalPopoverAnchor = evt.currentTarget;
  const popup = document.createElement('div');
  popup.className = 'bo-cal-popover';
  popup.id = 'mvcCalPopover';
  popup.innerHTML = kind === 'vessel' ? mvcCalVesselPopoverHtml(row) : mvcCalBargePopoverHtml(row, bargeIndex);
  document.body.appendChild(popup);
  mvcCalPositionPopover();
  setTimeout(() => document.addEventListener('mousedown', mvcCalPopoverOutsideHandler), 0);
  document.addEventListener('keydown', mvcCalPopoverEscHandler);
  window.addEventListener('scroll', mvcCalPositionPopover, true);
  window.addEventListener('resize', mvcCalPositionPopover);
}

function mvcCalPositionPopover() {
  const popup = document.getElementById('mvcCalPopover');
  if (!popup || !mvcCalPopoverAnchor) return;
  const rect = mvcCalPopoverAnchor.getBoundingClientRect();
  popup.style.top = `${rect.bottom + window.scrollY + 6}px`;
  popup.style.left = `${rect.left + window.scrollX}px`;
}

function mvcCalPopoverOutsideHandler(e) {
  const popup = document.getElementById('mvcCalPopover');
  if (popup && !popup.contains(e.target)) mvcCalClosePopover();
}

function mvcCalPopoverEscHandler(e) {
  if (e.key === 'Escape') mvcCalClosePopover();
}

function mvcCalClosePopover() {
  document.getElementById('mvcCalPopover')?.remove();
  document.removeEventListener('mousedown', mvcCalPopoverOutsideHandler);
  document.removeEventListener('keydown', mvcCalPopoverEscHandler);
  window.removeEventListener('scroll', mvcCalPositionPopover, true);
  window.removeEventListener('resize', mvcCalPositionPopover);
  mvcCalPopoverAnchor = null;
}

// --- Filters -----------------------------------------------------------

function mvcFilterFormHtml() {
  const companies = [...new Set(MVC_DATA.map(r => r.customerName))].sort();
  const vessels = [...new Set(MVC_DATA.map(r => r.vessel))].sort();
  return `
    <div class="bo-card">
      <div class="bo-section-title">Filter</div>
      <div class="ci-grid bo-filter-inline">
        ${boFilterFieldHtml('Shipper', `<select id="mvcFilterCompany"><option value="ALL">Semua Shipper</option>${companies.map(c => `<option value="${pcEscapeHtml(c)}">${pcEscapeHtml(c)}</option>`).join('')}</select>`)}
        ${boFilterFieldHtml('Kapal', `<select id="mvcFilterVessel"><option value="ALL">Semua Kapal</option>${vessels.map(v => `<option value="${pcEscapeHtml(v)}">${pcEscapeHtml(v)}</option>`).join('')}</select>`)}
        <div class="bo-filter-actions">
          <button class="btn btn-outline btn-icon" onclick="mvcReset()">Reset</button>
          <button class="btn btn-simpan btn-icon" onclick="mvcSearch()">Cari</button>
        </div>
      </div>
    </div>
  `;
}

function mvcSearch() {
  const company = document.getElementById('mvcFilterCompany').value;
  const vessel = document.getElementById('mvcFilterVessel').value;
  MVC_FILTERED = MVC_DATA.filter(row => {
    const matchesCompany = company === 'ALL' || row.customerName === company;
    const matchesVessel = vessel === 'ALL' || row.vessel === vessel;
    return matchesCompany && matchesVessel;
  });
  mvcCalClosePopover();
  document.getElementById('mvcViewWrap').outerHTML = mvcCalendarHtml(MVC_FILTERED);
}

function mvcReset() {
  ['mvcFilterCompany', 'mvcFilterVessel'].forEach(id => {
    const select = document.getElementById(id);
    select.value = 'ALL';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  mvcSearch();
}

async function renderMasterVesselCalendar(contentEl) {
  masterSetActiveNav('vessel-calendar');
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Kalender Kapal</h1>
      <div class="breadcrumb">Master <span class="current">/ Kalender Kapal</span></div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  try {
    const res = await apiFetch(MVC_API);
    if (!res.ok) throw new Error(`API ${res.status}`);
    MVC_DATA = await res.json();
    MVC_FILTERED = MVC_DATA;
    MVC_CAL_STATE = { mode: 'month', anchor: new Date() };
    contentEl.innerHTML = `
      <div class="page-head">
        <h1>Kalender Kapal</h1>
        <div class="breadcrumb">Master <span class="current">/ Kalender Kapal</span></div>
      </div>
      ${mvcFilterFormHtml()}
      ${mvcCalendarHtml(MVC_FILTERED)}
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Kalender Kapal</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}
