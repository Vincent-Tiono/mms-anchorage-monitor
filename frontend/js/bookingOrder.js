const BO_API_BASE = window.API_ORIGIN + '/api/booking-order';
// SVG icons for Aksi buttons (emoji glyphs like 🗐 render as tofu boxes on
// systems without a color-emoji font — SVG renders everywhere).
const BO_EYE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const BO_EDIT_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>';
// Document + pencil: signals "editable review" (vs. the plain eye used for read-only views).
const BO_EDIT_DOC_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v9.5"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10.4 12.6a2 2 0 1 1 3 3L8 21l-4 1 1-4Z"/></svg>';
const BO_TRASH_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
let BO_DATA = [];
let BO_FILTERED = [];
let BO_VIEW_MODE = 'table';
let BO_CAL_STATE = { mode: 'month', anchor: new Date() };

function boStatusClass(status) {
  const map = {
    EDITING: 'status-pending',
    REQUESTED: 'status-submitted',
    APPROVED: 'status-done',
    PEB_SUBMITTED: 'status-submitted',
    CLEARED_OUTBOUND: 'status-done',
    REJECTED: 'status-cancel',
    CANCELED: 'status-canceled',
  };
  return map[status] || 'status-pending';
}

// docs/adr/0018 — statuses after the Dokumen PEB is submitted; the whole order is locked.
const BO_PEB_LOCKED = ['PEB_SUBMITTED', 'CLEARED_OUTBOUND'];

function boStatusText(status) {
  return status === 'PEB_SUBMITTED' ? 'PEB SUBMITTED' : status === 'CLEARED_OUTBOUND' ? 'CLEARED OUTBOUND' : status;
}

function boStatusPill(status) {
  return `<span class="status-pill ${boStatusClass(status)}">${boStatusText(status)}</span>`;
}

function boYesNoPill(value) {
  return value
    ? `<span class="yesno-pill yesno-yes" title="Ya">✓</span>`
    : `<span class="yesno-pill yesno-no" title="Tidak">✕</span>`;
}

function boFilterFieldHtml(label, inputHtml) {
  return `<div class="ci-field"><label>${label}</label>${inputHtml}</div>`;
}

// Options come from the loaded rows, so each dropdown only offers values
// that actually appear in the table column it filters.
function boFilterSelectHtml(id, pick, searchPlaceholder) {
  const values = [...new Set(BO_DATA.map(pick).map(v => (v || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const search = searchPlaceholder ? ` data-search-placeholder="${searchPlaceholder}"` : '';
  return `<select id="${id}" class="master-safe"${search}>
    <option value="ALL">Semua</option>
    ${values.map(v => `<option value="${pcEscapeHtml(v)}">${pcEscapeHtml(v)}</option>`).join('')}
  </select>`;
}

// Not readonly (unlike form date fields) so a chosen date can be deleted to clear the filter.
function boFilterDateRangeHtml(fromId, toId, fromValue = '', toValue = '') {
  const input = (id, value) => `<input type="text" id="${id}" class="master-safe" placeholder="dd-MM-yyyy" maxlength="10" value="${value}" onclick="pcOpenDatePicker(this)">`;
  return `<div class="bo-filter-range">${input(fromId, fromValue)}<span>~</span>${input(toId, toValue)}</div>`;
}

function boFilterFormHtml() {
  return `
    <div class="bo-card">
      <button type="button" class="bo-filter-head master-safe" onclick="boToggleFilterSection(this)">
        <span class="bo-section-title">Informasi Order</span>
        <span class="bo-expand-btn open" title="Sembunyikan filter">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </span>
      </button>
      <div class="bo-filter-body" id="boFilterBody">
        <div class="ci-grid" style="margin-bottom:24px;">
          ${boFilterFieldHtml('Status', `
            <select id="boFilterStatus" class="master-safe">
              <option value="ALL">Semua</option>
              <option value="EDITING">Draft</option>
              <option value="REQUESTED">Menunggu Persetujuan</option>
              <option value="APPROVED">Disetujui</option>
              <option value="PEB_SUBMITTED">PEB Diajukan</option>
              <option value="CLEARED_OUTBOUND">Cleared Outbound</option>
              <option value="REJECTED">Ditolak</option>
              <option value="CANCELED">Dibatalkan</option>
            </select>
          `)}
          ${boFilterFieldHtml('Nomor Booking', `<input type="text" id="boFilterBookingNumber" class="master-safe" placeholder="Cari nomor booking">`)}
          ${boFilterFieldHtml('Jenis Pengiriman', boFilterSelectHtml('boFilterShippingType', r => r.shippingType))}
          ${boFilterFieldHtml('Buyer', boFilterSelectHtml('boFilterBuyer', r => r.buyer, 'Cari buyer...'))}
        </div>
        <div class="bo-section-title">Kapal &amp; Pihak Terkait</div>
        <div class="ci-grid" style="margin-bottom:24px;">
          ${boFilterFieldHtml('Kapal', boFilterSelectHtml('boFilterVessel', r => r.vessel, 'Cari kapal...'))}
          ${boFilterFieldHtml('Jenis Kapal', boFilterSelectHtml('boFilterVesselType', r => r.vesselType))}
          ${boFilterFieldHtml('Destination', boFilterSelectHtml('boFilterDestination', boDestinationValue, 'Cari destination...'))}
          ${boFilterFieldHtml('ETA~ETD', boFilterDateRangeHtml('boFilterEtaFrom', 'boFilterEtdTo'))}
          ${boFilterFieldHtml('Lay Can', boFilterDateRangeHtml('boFilterLayCanFrom', 'boFilterLayCanTo'))}
          ${boFilterFieldHtml('Agent', boFilterSelectHtml('boFilterAgent', r => r.agent, 'Cari agent...'))}
          ${boFilterFieldHtml('Surveyor', boFilterSelectHtml('boFilterSurveyor', r => r.surveyor, 'Cari surveyor...'))}
        </div>
      </div>
    </div>
    <div class="bo-toolbar">
      <button class="btn btn-outline btn-icon master-safe" onclick="boSearch()">Cari</button>
      <button class="btn btn-export btn-icon master-safe" onclick="boExport()">Export</button>
      <button class="btn btn-outline btn-icon master-safe" id="boViewToggleBtn" onclick="boToggleView()">Calendar View</button>
      <button class="btn btn-simpan btn-icon" onclick="boAdd()">+ Tambah</button>
    </div>
  `;
}

function boDestinationValue(row) {
  if (!row.destinationNation && !row.destinationPort) return '';
  return `${row.destinationNation || ''}-${row.destinationPort || ''}`;
}

function boDestinationText(row) {
  if (!row.destinationNation && !row.destinationPort) return '<span class="bo-empty-cell">-</span>';
  return `${row.destinationNation || ''}-${row.destinationPort || ''}`;
}

function boRowHtml(row, index) {
  return `
    <tr>
      <td>${index + 1}</td>
      <td>${boStatusPill(row.status)}</td>
      <td>${row.bookNumber}</td>
      <td>${row.shippingType}</td>
      <td>${row.buyer || '<span class="bo-empty-cell">-</span>'}</td>
      <td>${row.vessel}</td>
      <td>${row.vesselType}</td>
      <td>${boDestinationText(row)}</td>
      <td style="white-space:nowrap;">${row.eta}${row.etd ? `~${row.etd}` : ''}</td>
      <td style="white-space:nowrap;">${row.layCanFrom || row.layCanTo ? `${row.layCanFrom || ''}-${row.layCanTo || ''}` : '<span class="bo-empty-cell">-</span>'}</td>
      <td>${row.agent || '<span class="bo-empty-cell">-</span>'}</td>
      <td>${row.surveyor || '<span class="bo-empty-cell">-</span>'}</td>
      <td>${boYesNoPill(row.joinCargo)}</td>
      <td>${row.joinCargoCode || '<span class="bo-empty-cell">-</span>'}</td>
      <td class="doc-actions">
        ${MASTER_VIEW_CUSTOMER_ID ? `
          <button class="doc-btn doc-btn-download bo-master-view-btn" title="Lihat Detail" onclick="boMasterView('${row.bookNumber}')">${BO_EYE_ICON}</button>
        ` : `
          ${(row.status === 'EDITING' || row.status === 'REJECTED' || row.status === 'REQUESTED' || row.status === 'APPROVED') ? `<button class="doc-btn doc-btn-upload" title="Edit Booking Order Form" onclick="boEditForm('${row.bookNumber}')">${BO_EDIT_ICON}</button>` : ''}
          <button class="doc-btn doc-btn-download" title="Edit Review" onclick="boEditReview('${row.bookNumber}')">${BO_EDIT_DOC_ICON}</button>
          ${(row.status === 'EDITING' || row.status === 'REQUESTED') && !row.masukKpAt ? `<button class="doc-btn doc-btn-delete" title="Batalkan Booking Order" onclick="boCancelRow('${row.bookNumber}')">${BO_TRASH_ICON}</button>` : ''}
        `}
      </td>
    </tr>
  `;
}

function boTableHtml(rows) {
  return `
    <div id="boViewWrap" class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead>
          <tr>
            <th>#</th><th>Status</th><th>Nomor Booking</th><th>Jenis Pengiriman</th><th>Buyer</th><th>Kapal</th><th>Jenis Kapal</th><th>Destination</th>
            <th>ETA~ETD</th><th>Lay Can</th><th>Agent</th><th>Surveyor</th>
            <th>Join Cargo</th><th>Kode Join Cargo</th><th>Aksi</th>
          </tr>
        </thead>
        <tbody>${rows.length ? rows.map(boRowHtml).join('') : `<tr><td colspan="15" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`}</tbody>
      </table>
    </div>
  `;
}

// --- Calendar View ---------------------------------------------------------
// Plots the same BO rows as the table: one bar per order (single day, on its
// `eta`) plus one bar per barge trip in `review.barges[]` spanning from its
// Departure Time through its ETA — multi-day trips draw as a bar swiping
// across the days it covers, not just a marker on the last day.

function boCalParseToDate(str) {
  if (!str) return null;
  const datePart = String(str).trim().split(/\s+/)[0];
  const iso = pcParseDate(datePart);
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function boCalKey(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function boCalAddDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function boCalWeekStart(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function boCalWeekRangeLabel(anchor) {
  const start = boCalWeekStart(anchor);
  const end = boCalAddDays(start, 6);
  const fmt = d => `${d.getDate()} ${PC_MONTH_NAMES[d.getMonth()]}`;
  return `${fmt(start)} – ${fmt(end)} ${end.getFullYear()}`;
}

// One span per order (ETA -> ETD, whichever end is present if only one date
// is set) and one per barge trip (Departure Time -> ETA, same fallback rule).
function boCalSpansForRows(rows) {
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
      let start = boCalParseToDate(b.date); // Departure Time
      let end = boCalParseToDate(b.eta); // ETA
      if (!start && !end) return;
      if (!start) start = end;
      if (!end) end = start;
      if (start > end) { const t = start; start = end; end = t; }
      spans.push({ type: 'barge', start, end, row, barge: b, bargeIndex: i });
    });
  });
  return spans;
}

function boCalHeaderHtml() {
  const label = BO_CAL_STATE.mode === 'month'
    ? `${PC_MONTH_NAMES[BO_CAL_STATE.anchor.getMonth()]} ${BO_CAL_STATE.anchor.getFullYear()}`
    : boCalWeekRangeLabel(BO_CAL_STATE.anchor);
  return `
    <div class="bo-cal-header">
      <div class="bo-cal-nav">
        <button type="button" class="pc-dp-nav bo-cal-nav-btn" onclick="boCalNav(-1)">&lsaquo;</button>
        <span class="bo-cal-label">${label}</span>
        <button type="button" class="pc-dp-nav bo-cal-nav-btn" onclick="boCalNav(1)">&rsaquo;</button>
        <button type="button" class="btn btn-outline btn-icon bo-cal-today-btn" onclick="boCalToday()">Hari Ini</button>
      </div>
      <div class="bo-cal-mode-switch">
        <button type="button" class="bo-cal-mode-btn ${BO_CAL_STATE.mode === 'month' ? 'active' : ''}" onclick="boCalSetMode('month')">Bulan</button>
        <button type="button" class="bo-cal-mode-btn ${BO_CAL_STATE.mode === 'week' ? 'active' : ''}" onclick="boCalSetMode('week')">Minggu</button>
      </div>
    </div>
  `;
}

const BO_CAL_BAR_H = 20;
const BO_CAL_BAR_GAP = 3;
const BO_CAL_DAYNUM_H = 24;

// One color per MV — its own bar and all its barge bars share it (tinted for barges).
const BO_CAL_GROUP_COLORS = [
  '#2f6fed', '#e2703a', '#2fa84f', '#b23bce', '#d6438c',
  '#1fa6a6', '#c9a227', '#6a5acd', '#c0392b', '#4b6584',
];

function boCalGroupColor(bookNumber) {
  const s = String(bookNumber || '');
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return BO_CAL_GROUP_COLORS[hash % BO_CAL_GROUP_COLORS.length];
}

function boCalHexToRgba(hex, alpha) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function boCalBarHtml(placed) {
  const { span, colStart, colEnd, lane, continuesBefore, continuesAfter } = placed;
  const left = `calc(${colStart} / 7 * 100%)`;
  const width = `calc(${colEnd - colStart + 1} / 7 * 100% - 4px)`;
  const top = `${BO_CAL_DAYNUM_H + lane * (BO_CAL_BAR_H + BO_CAL_BAR_GAP)}px`;
  const color = boCalGroupColor(span.row.bookNumber);
  const colorStyle = span.type === 'vessel'
    ? `background:${color};color:#fff;`
    : `background:${boCalHexToRgba(color, 0.18)};color:${color};`;
  const style = `left:${left};width:${width};top:${top};${colorStyle}`;
  if (span.type === 'vessel') {
    const etd = boRowDetail(span.row).etd;
    const vLabel = `${continuesBefore ? '← ' : ''}${pcEscapeHtml(span.row.vessel)}${continuesAfter ? ' →' : ''}`;
    return `<button type="button" class="bo-cal-bar" style="${style}" title="${pcEscapeHtml(span.row.vessel)} · ${pcEscapeHtml(span.row.bookNumber)}: ${pcEscapeHtml(span.row.eta || '')} → ${pcEscapeHtml(etd || '')}" onclick="boCalOpenPopover(event,'vessel','${span.row.bookNumber}')">${vLabel}</button>`;
  }
  const b = span.barge;
  const label = `${continuesBefore ? '← ' : ''}⛴ ${pcEscapeHtml(borBargeLabel(b.barge))}${continuesAfter ? ' →' : ''}`;
  return `<button type="button" class="bo-cal-bar" style="${style}" title="${pcEscapeHtml(borBargeLabel(b.barge))} (${pcEscapeHtml(span.row.vessel)}): ${pcEscapeHtml(b.date || '')} → ${pcEscapeHtml(b.eta || '')}" onclick="boCalOpenPopover(event,'barge','${span.row.bookNumber}',${span.bargeIndex})">${label}</button>`;
}

// Renders one 7-day strip (a month-view week row, or the whole week-view).
// Spans overlapping this strip are laid out into non-overlapping lanes and
// drawn as absolutely-positioned bars spanning their day columns.
function boCalWeekRowHtml(weekStart, spans, currentMonth) {
  const weekEnd = boCalAddDays(weekStart, 6);
  const todayKey = boCalKey(new Date());

  const overlapping = spans.filter(s => s.end >= weekStart && s.start <= weekEnd);
  // Group by MV (bookNumber) so each vessel's barges pack near it, and sort the
  // vessel span before its own barges so it lands in the topmost lane of the group.
  const groupStart = new Map();
  overlapping.forEach(s => {
    const cur = groupStart.get(s.row.bookNumber);
    if (!cur || s.start < cur) groupStart.set(s.row.bookNumber, s.start);
  });
  overlapping.sort((a, b) => {
    const ga = groupStart.get(a.row.bookNumber), gb = groupStart.get(b.row.bookNumber);
    if (ga - gb !== 0) return ga - gb;
    if (a.row.bookNumber !== b.row.bookNumber) return a.row.bookNumber < b.row.bookNumber ? -1 : 1;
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
      <div class="bo-cal-bars-layer">${placed.map(boCalBarHtml).join('')}</div>
    </div>
  `;
}

function boCalMonthGridHtml(spans) {
  const year = BO_CAL_STATE.anchor.getFullYear();
  const month = BO_CAL_STATE.anchor.getMonth();
  const firstWeekStart = boCalWeekStart(new Date(year, month, 1));
  const weeksHtml = [];
  for (let w = 0; w < 6; w++) {
    weeksHtml.push(boCalWeekRowHtml(boCalAddDays(firstWeekStart, w * 7), spans, month));
  }
  return `
    <div class="bo-cal-weekdays">${PC_WEEKDAY_NAMES.map(w => `<div>${w}</div>`).join('')}</div>
    ${weeksHtml.join('')}
  `;
}

function boCalWeekGridHtml(spans) {
  const weekStart = boCalWeekStart(BO_CAL_STATE.anchor);
  return `
    <div class="bo-cal-weekdays">${PC_WEEKDAY_NAMES.map((w, i) => `<div>${w} <span class="bo-cal-weekdays-date">${boCalAddDays(weekStart, i).getDate()}</span></div>`).join('')}</div>
    ${boCalWeekRowHtml(weekStart, spans, null)}
  `;
}

function boCalendarHtml(rows) {
  const spans = boCalSpansForRows(rows);
  const body = BO_CAL_STATE.mode === 'month' ? boCalMonthGridHtml(spans) : boCalWeekGridHtml(spans);
  return `
    <div id="boViewWrap" class="bo-cal-wrap doc-card">
      ${boCalHeaderHtml()}
      ${body}
    </div>
  `;
}

function boCalNav(delta) {
  boCalClosePopover();
  if (BO_CAL_STATE.mode === 'month') {
    BO_CAL_STATE.anchor = new Date(BO_CAL_STATE.anchor.getFullYear(), BO_CAL_STATE.anchor.getMonth() + delta, 1);
  } else {
    const d = new Date(BO_CAL_STATE.anchor);
    d.setDate(d.getDate() + delta * 7);
    BO_CAL_STATE.anchor = d;
  }
  document.getElementById('boViewWrap').outerHTML = boCalendarHtml(BO_FILTERED);
}

function boCalToday() {
  boCalClosePopover();
  BO_CAL_STATE.anchor = new Date();
  document.getElementById('boViewWrap').outerHTML = boCalendarHtml(BO_FILTERED);
}

function boCalSetMode(mode) {
  boCalClosePopover();
  BO_CAL_STATE.mode = mode;
  document.getElementById('boViewWrap').outerHTML = boCalendarHtml(BO_FILTERED);
}

function boCalVesselPopoverHtml(row) {
  return `
    <div class="bo-cal-popover-title">${pcEscapeHtml(row.vessel)}</div>
    <div class="bo-cal-popover-row"><span>Nomor Booking</span><span>${pcEscapeHtml(row.bookNumber)}</span></div>
    <div class="bo-cal-popover-row"><span>Status</span>${boStatusPill(row.status)}</div>
    <div class="bo-cal-popover-row"><span>ETA</span><span>${pcEscapeHtml(row.eta || '-')}</span></div>
    <div class="bo-cal-popover-row"><span>ETD</span><span>${pcEscapeHtml(boRowDetail(row).etd || '-')}</span></div>
  `;
}

function boCalBargePopoverHtml(row, bargeIndex) {
  const b = (boRowReview(row).barges || [])[bargeIndex];
  if (!b) return `<div class="bo-cal-popover-row">Data tidak ditemukan.</div>`;
  return `
    <div class="bo-cal-popover-title">⛴ ${pcEscapeHtml(borBargeLabel(b.barge))}</div>
    <div class="bo-cal-popover-row"><span>Kapal</span><span>${pcEscapeHtml(row.vessel)}</span></div>
    <div class="bo-cal-popover-row"><span>Tugboat</span><span>${b.tug ? pcEscapeHtml(borTugLabel(b.tug)) : '-'}</span></div>
    <div class="bo-cal-popover-row"><span>Cargo Aktual</span><span>${b.aktual || '-'} MT</span></div>
    <div class="bo-cal-popover-row"><span>Departure</span><span>${pcEscapeHtml(b.date || '-')}</span></div>
    <div class="bo-cal-popover-row"><span>ETA</span><span>${pcEscapeHtml(b.eta || '-')}</span></div>
  `;
}

function boCalOpenPopover(evt, kind, bookNumber, bargeIndex) {
  evt.stopPropagation();
  boCalClosePopover();
  const row = boFindRow(bookNumber);
  if (!row) return;
  const rect = evt.currentTarget.getBoundingClientRect();
  const popup = document.createElement('div');
  popup.className = 'bo-cal-popover';
  popup.id = 'boCalPopover';
  popup.style.top = `${rect.bottom + 6}px`;
  popup.style.left = `${rect.left}px`;
  popup.innerHTML = kind === 'vessel' ? boCalVesselPopoverHtml(row) : boCalBargePopoverHtml(row, bargeIndex);
  document.body.appendChild(popup);
  setTimeout(() => document.addEventListener('mousedown', boCalPopoverOutsideHandler), 0);
  document.addEventListener('keydown', boCalPopoverEscHandler);
}

function boCalPopoverOutsideHandler(e) {
  const popup = document.getElementById('boCalPopover');
  if (popup && !popup.contains(e.target)) boCalClosePopover();
}

function boCalPopoverEscHandler(e) {
  if (e.key === 'Escape') boCalClosePopover();
}

function boCalClosePopover() {
  document.getElementById('boCalPopover')?.remove();
  document.removeEventListener('mousedown', boCalPopoverOutsideHandler);
  document.removeEventListener('keydown', boCalPopoverEscHandler);
}

async function renderBookingSingleOrder(contentEl) {
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Order Tunggal</h1>
      <div class="breadcrumb">Shipping Order / Reguler <span class="current">/ Order Tunggal</span></div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  try {
    const res = await apiFetch(scopedUrl(BO_API_BASE));
    if (!res.ok) throw new Error(`API ${res.status}`);
    BO_DATA = await res.json();
    BO_FILTERED = BO_DATA;
    BO_VIEW_MODE = 'table';
    BO_CAL_STATE = { mode: 'month', anchor: new Date() };
    contentEl.innerHTML = `
      <div class="page-head">
        <h1>Order Tunggal</h1>
        <div class="breadcrumb">Shipping Order / Reguler <span class="current">/ Order Tunggal</span></div>
      </div>
      ${boFilterFormHtml()}
      ${boViewHtml(BO_FILTERED)}
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Order Tunggal</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
  contentEl.scrollTop = 0;
}

function boSearch() {
  const val = id => (document.getElementById(id).value || '').trim();
  const term = val('boFilterBookingNumber').toLowerCase();
  const selects = [
    ['boFilterStatus', r => r.status],
    ['boFilterShippingType', r => r.shippingType],
    ['boFilterBuyer', r => r.buyer],
    ['boFilterVessel', r => r.vessel],
    ['boFilterVesselType', r => r.vesselType],
    ['boFilterDestination', boDestinationValue],
    ['boFilterAgent', r => r.agent],
    ['boFilterSurveyor', r => r.surveyor],
  ].map(([id, pick]) => [val(id), pick]).filter(([v]) => v && v !== 'ALL');
  const etaFrom = pcParseDateTime(val('boFilterEtaFrom'));
  const etdTo = pcParseDateTime(val('boFilterEtdTo'));
  const layFrom = pcParseDateTime(val('boFilterLayCanFrom'));
  const layTo = pcParseDateTime(val('boFilterLayCanTo'));
  BO_FILTERED = BO_DATA.filter(row => {
    if (term && !row.bookNumber.toLowerCase().includes(term)) return false;
    if (!selects.every(([v, pick]) => (pick(row) || '').trim() === v)) return false;
    if (!boRangeOverlaps(row.eta, row.etd, etaFrom, etdTo)) return false;
    if (!boRangeOverlaps(row.layCanFrom, row.layCanTo, layFrom, layTo)) return false;
    return true;
  });
  boCalClosePopover();
  document.getElementById('boViewWrap').outerHTML = boViewHtml(BO_FILTERED);
}

// True when the row's [start, end] period overlaps the filter [from, to].
// A missing row end falls back to its start; a missing filter bound is open.
function boRangeOverlaps(rowStart, rowEnd, from, to) {
  if (!from && !to) return true;
  const start = pcParseDateTime(rowStart) || pcParseDateTime(rowEnd);
  const end = pcParseDateTime(rowEnd) || start;
  if (!start) return false;
  if (from && end < from) return false;
  if (to && start > to) return false;
  return true;
}

function boToggleFilterSection(headBtn) {
  const body = document.getElementById('boFilterBody');
  if (!body) return;
  const open = body.style.display !== 'none';
  body.style.display = open ? 'none' : '';
  const expandBtn = headBtn.querySelector('.bo-expand-btn');
  expandBtn.classList.toggle('open', !open);
  expandBtn.title = open ? 'Tampilkan filter' : 'Sembunyikan filter';
}

function boViewHtml(rows) {
  return BO_VIEW_MODE === 'calendar' ? boCalendarHtml(rows) : boTableHtml(rows);
}

function boToggleView() {
  boCalClosePopover();
  BO_VIEW_MODE = BO_VIEW_MODE === 'calendar' ? 'table' : 'calendar';
  const btn = document.getElementById('boViewToggleBtn');
  if (btn) btn.textContent = BO_VIEW_MODE === 'calendar' ? 'Table View' : 'Calendar View';
  document.getElementById('boViewWrap').outerHTML = boViewHtml(BO_FILTERED);
}

function boExport() {
  const headers = ['Status', 'Nomor Booking', 'Jenis Pengiriman', 'Buyer', 'Kapal', 'Jenis Kapal', 'Destination', 'ETA~ETD', 'Lay Can', 'Agent', 'Surveyor', 'Join Cargo', 'Kode Join Cargo'];
  const rows = BO_DATA.map(r => [r.status, r.bookNumber, r.shippingType, r.buyer, r.vessel, r.vesselType, (r.destinationNation || r.destinationPort) ? `${r.destinationNation || ''}-${r.destinationPort || ''}` : '', `${r.eta || ''}${r.etd ? `~${r.etd}` : ''}`, (r.layCanFrom || r.layCanTo) ? `${r.layCanFrom || ''}-${r.layCanTo || ''}` : '', r.agent, r.surveyor, r.joinCargo ? 'Ya' : 'Tidak', r.joinCargoCode]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pdpFileName('Order Tunggal', pdpTodayStamp()) + '.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function boAdd() {
  renderBookingOrderForm(document.getElementById('content'));
}

// --- Booking Order Form (Tambah) ---

const BOF_COUNTRIES = [
  'Afghanistan', 'Åland Islands', 'Albania', 'Algeria', 'American Samoa', 'Andorra', 'Angola', 'Anguilla',
  'Antarctica', 'Antigua and Barbuda', 'Argentina', 'Armenia', 'Aruba', 'Australia', 'Austria', 'Azerbaijan',
  'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados', 'Belarus', 'Belgium', 'Belize', 'Benin', 'Bermuda', 'Bhutan',
  'Bolivia', 'Bonaire, Sint Eustatius and Saba', 'Bosnia and Herzegovina', 'Botswana', 'Bouvet Island', 'Brazil',
  'British Indian Ocean Territory', 'Brunei Darussalam', 'Bulgaria', 'Burkina Faso', 'Burundi', 'Cabo Verde',
  'Cambodia', 'Cameroon', 'Canada', 'Cayman Islands', 'Central African Republic', 'Chad', 'Chile', 'China',
  'Christmas Island', 'Cocos (Keeling) Islands', 'Colombia', 'Comoros', 'Congo', 'Congo (Democratic Republic)',
  'Cook Islands', 'Costa Rica', 'Croatia', 'Cuba', 'Curaçao', 'Cyprus', 'Czechia', "Côte d'Ivoire", 'Denmark',
  'Djibouti', 'Dominica', 'Dominican Republic', 'Ecuador', 'Egypt', 'El Salvador', 'Equatorial Guinea',
  'Eritrea', 'Estonia', 'Eswatini', 'Ethiopia', 'Falkland Islands', 'Faroe Islands', 'Fiji', 'Finland',
  'France', 'French Guiana', 'French Polynesia', 'French Southern Territories', 'Gabon', 'Gambia', 'Georgia',
  'Germany', 'Ghana', 'Gibraltar', 'Greece', 'Greenland', 'Grenada', 'Guadeloupe', 'Guam', 'Guatemala',
  'Guernsey', 'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Heard Island and McDonald Islands', 'Holy See',
  'Honduras', 'Hong Kong', 'Hungary', 'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Isle of Man',
  'Israel', 'Italy', 'Jamaica', 'Japan', 'Jersey', 'Jordan', 'Kazakhstan', 'Kenya', 'Kiribati', 'Korea (North)',
  'Korea (South)', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia', 'Libya',
  'Liechtenstein', 'Lithuania', 'Luxembourg', 'Macao', 'Madagascar', 'Malawi', 'Malaysia', 'Maldives', 'Mali',
  'Malta', 'Marshall Islands', 'Martinique', 'Mauritania', 'Mauritius', 'Mayotte', 'Mexico', 'Micronesia',
  'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Montserrat', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia',
  'Nauru', 'Nepal', 'Netherlands', 'New Caledonia', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'Niue',
  'Norfolk Island', 'North Macedonia', 'Northern Mariana Islands', 'Norway', 'Oman', 'Pakistan', 'Palau',
  'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Pitcairn', 'Poland',
  'Portugal', 'Puerto Rico', 'Qatar', 'Romania', 'Russian Federation', 'Rwanda', 'Réunion', 'Saint Barthélemy',
  'Saint Helena', 'Saint Kitts and Nevis', 'Saint Lucia', 'Saint Martin', 'Saint Pierre and Miquelon',
  'Saint Vincent and the Grenadines', 'Samoa', 'San Marino', 'Sao Tome and Principe', 'Saudi Arabia', 'Senegal',
  'Serbia', 'Seychelles', 'Sierra Leone', 'Singapore', 'Sint Maarten', 'Slovakia', 'Slovenia',
  'Solomon Islands', 'Somalia', 'South Africa', 'South Georgia and the South Sandwich Islands', 'South Sudan',
  'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Svalbard and Jan Mayen', 'Sweden', 'Switzerland',
  'Syrian Arab Republic', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tokelau',
  'Tonga', 'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Turks and Caicos Islands', 'Tuvalu',
  'Uganda', 'Ukraine', 'United Arab Emirates', 'United Kingdom', 'United States', 'United States Minor Outlying Islands',
  'Uruguay', 'Uzbekistan', 'Vanuatu', 'Venezuela', 'Vietnam', 'Virgin Islands (British)', 'Virgin Islands (U.S.)',
  'Wallis and Futuna', 'Western Sahara', 'Yemen', 'Zambia', 'Zimbabwe'
];
const BOF_CARGO_TYPES = ['Batu Bara', 'Nikel', 'Palm Kernel Shells', 'BBM', 'Ammonium Nitrate', 'Ferro Nickel', 'General Cargo', 'Semicoke', 'Konstruksi (Gencar)', 'CPO', 'Lainnya'];
const BOF_AGENTS = ['PT. WAHYU LANGGENG', 'PT. SAMUDERA AGENCY', 'PT. PELAYARAN NUSANTARA', 'PT. PENASCOP MARITIM INDONESIA'];
const BOF_SURVEYORS = ['PT. SUCOFINDO', 'PT. SURVEYOR INDONESIA', 'PT. GEOSERVICES', 'PT. Jasa Mutu Mineral Indonesia'];

let BOF_ID_SEQ = 1;
const BOF_STATE = { shippingInstructions: [], form3Ds: [], vesselType: '', prefill: null, editingBookNumber: null };
const BOF_VESSELS = [];
const BOF_VESSEL_GRT = {};
const BOF_VESSEL_DATA = {};

function bofFieldHtml(label, inputHtml, required) {
  return `<div class="ci-field"><label>${label}${required ? ' <span class="req">*</span>' : ''}</label>${inputHtml}</div>`;
}

function bofOptionsHtml(values, selected) {
  return values.map(v => `<option value="${pcEscapeHtml(v)}"${v === selected ? ' selected' : ''}>${pcEscapeHtml(v)}</option>`).join('');
}

function bofCountrySelectHtml(initial) {
  return `
    <div class="bof-country-select" id="bofCountrySelect">
      <input type="hidden" id="bofCountry" value="${initial ? pcEscapeHtml(initial) : ''}">
      <button type="button" class="bof-country-trigger" id="bofCountryTrigger" onclick="bofToggleCountryPanel()">${initial ? pcEscapeHtml(initial) : 'Pilih Negara'}</button>
      <div class="bof-country-panel" id="bofCountryPanel">
        <input type="text" class="bof-country-search" id="bofCountrySearch" placeholder="Cari negara..." autocomplete="off" oninput="bofFilterCountries(this.value)">
        <div class="bof-country-list" id="bofCountryList">${bofCountryItemsHtml(BOF_COUNTRIES)}</div>
      </div>
    </div>
  `;
}

function bofCountryItemsHtml(list) {
  if (!list.length) return `<div class="bof-country-empty">Tidak ditemukan</div>`;
  return list.map(name => `<div class="bof-country-item" onclick="bofSelectCountry('${pcEscapeHtml(name).replace(/'/g, "\\'")}')">${pcEscapeHtml(name)}</div>`).join('');
}

function bofToggleCountryPanel() {
  const panel = document.getElementById('bofCountryPanel');
  const opening = !panel.classList.contains('open');
  panel.classList.toggle('open', opening);
  if (opening) {
    const search = document.getElementById('bofCountrySearch');
    search.value = '';
    document.getElementById('bofCountryList').innerHTML = bofCountryItemsHtml(BOF_COUNTRIES);
    search.focus();
  }
}

function bofFilterCountries(q) {
  const query = q.trim().toLowerCase();
  const filtered = query ? BOF_COUNTRIES.filter(c => c.toLowerCase().includes(query)) : BOF_COUNTRIES;
  document.getElementById('bofCountryList').innerHTML = bofCountryItemsHtml(filtered);
}

function bofSelectCountry(name) {
  document.getElementById('bofCountry').value = name;
  document.getElementById('bofCountryTrigger').textContent = name;
  document.getElementById('bofCountryPanel').classList.remove('open');
}

document.addEventListener('click', (e) => {
  const wrap = document.getElementById('bofCountrySelect');
  if (wrap && !wrap.contains(e.target)) {
    document.getElementById('bofCountryPanel')?.classList.remove('open');
  }
});

function bofFormatThousands(value) {
  const raw = String(value == null ? '' : value).replace(/,/g, '').trim();
  if (!raw) return '';
  const [intPart, decPart] = raw.split('.');
  const formattedInt = intPart.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
}

function bofUnformatNumber(value) {
  return String(value == null ? '' : value).replace(/,/g, '').trim();
}

function bofOnNumberInput(el) {
  const cursorFromEnd = el.value.length - el.selectionEnd;
  let raw = el.value.replace(/[^0-9.]/g, '');
  const firstDot = raw.indexOf('.');
  if (firstDot !== -1) raw = raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
  el.value = bofFormatThousands(raw);
  const newPos = Math.max(0, el.value.length - cursorFromEnd);
  el.setSelectionRange(newPos, newPos);
}

function bofNumberInputHtml(id, value, extraStyle, extraAttr) {
  const formatted = bofFormatThousands(value);
  return `<input type="text" inputmode="decimal" id="${id}" style="${extraStyle || ''}"${formatted ? ` value="${pcEscapeHtml(formatted)}"` : ''} oninput="bofOnNumberInput(this)" ${extraAttr || ''}>`;
}

function bofMtInputHtml(id, value) {
  return `
    <div style="position:relative;">
      ${bofNumberInputHtml(id, value, 'padding-right:44px;')}
      <span style="position:absolute;right:1px;top:1px;bottom:1px;background:#eef1f4;border-left:1px solid #cdd3d9;border-radius:0 4px 4px 0;display:flex;align-items:center;padding:0 12px;font-size:13px;color:#555;">MT</span>
    </div>
  `;
}

function bofVesselSectionHtml() {
  const vessels = [...new Set([...BO_DATA.map(r => r.vessel), ...BOF_VESSELS])];
  const p = BOF_STATE.prefill || {};
  return `
    <div class="bo-card">
      <div class="bof-section-title">Buyer &amp; Vessel</div>
      <div class="ci-grid ci-grid-3col">
        <div class="ci-field">
          <label>Buyer <span class="req">*</span></label>
          <input type="text" id="bofBuyer" value="${p.buyer ? pcEscapeHtml(p.buyer) : ''}">
        </div>
        <div class="ci-field">
          <label>Vessel <span class="req">*</span> <a class="bof-link bof-hint-inline" onclick="bofAddVessel()">+ Tambah Vessel</a></label>
          <div class="bof-vessel-row">
            <select id="bofVessel" onchange="bofRefreshVesselEditBtn()"><option value="">Pilih Kapal</option>${bofOptionsHtml(vessels, p.vessel)}</select>
            <button type="button" class="bof-vessel-edit-btn" id="bofVesselEditBtn" title="Edit detail vessel" onclick="bofEditVessel()"${p.vessel ? '' : ' disabled'}>✎</button>
          </div>
        </div>
        ${bofFieldHtml('Vessel Type', `
          <div class="bof-toggle-group">
            ${['Gear', 'Gearless'].map(v => `<button type="button" class="bof-toggle-btn${BOF_STATE.vesselType === v ? ' active' : ''}" onclick="bofSelectVesselType('${v}')">${v}</button>`).join('')}
          </div>
        `, true)}
      </div>
    </div>
  `;
}

function bofSelectVesselType(value) {
  BOF_STATE.vesselType = value;
  document.querySelectorAll('.bof-toggle-btn').forEach(btn => btn.classList.toggle('active', btn.textContent === value));
}

function bofRefreshVesselEditBtn() {
  const btn = document.getElementById('bofVesselEditBtn');
  if (!btn) return;
  btn.disabled = !document.getElementById('bofVessel').value;
}

function bofRouteScheduleSectionHtml() {
  const p = BOF_STATE.prefill || {};
  return `
    <div class="bo-card">
      <div class="bof-section-title">Route &amp; Schedule</div>
      <div class="ci-grid" style="margin-bottom:22px;">
        ${(() => {
          // Only one Last Port exists (Tanjung Santan) — the multi-port selector and its
          // "+ Tambah Port" management flow were removed per the customer's field changes;
          // the single registered point (still sourced from booking_order_loading_points,
          // in case it's ever renamed) is the default, but both fields are free-text editable.
          const lp = BOF_LOADING_POINTS[0] || { nama: '', kode: '' };
          return `
        <div class="ci-field">
          <label>Last Port <span class="req">*</span></label>
          <input type="text" id="bofLoadingPoint" value="${pcEscapeHtml(p.loadingPoint || lp.nama)}">
        </div>
        <div class="ci-field">
          <label>Last Port Code <span class="req">*</span></label>
          <input type="text" id="bofLoadingPointCode" value="${pcEscapeHtml(p.loadingPointCode || lp.kode || '')}">
        </div>`;
        })()}
      </div>
      <div class="ci-grid ci-grid-3col" style="margin-bottom:22px;">
        ${bofFieldHtml('Destination Country', bofCountrySelectHtml(p.destinationNation), true)}
        ${bofFieldHtml('Destination Port', `<input type="text" id="bofShippingDestination" value="${p.destinationPort ? pcEscapeHtml(p.destinationPort) : ''}">`, true)}
        ${bofFieldHtml('Destination Port Code', `<input type="text" id="bofDestinationPortCode" value="${p.destinationPortCode ? pcEscapeHtml(p.destinationPortCode) : ''}">`, true)}
      </div>
      <div class="ci-grid ci-grid-4col">
        ${bofFieldHtml('Estimate Arrival', `<input type="text" id="bofEta" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="pcOpenDatePicker(this)" value="${p.eta ? pcEscapeHtml(p.eta) : ''}">`, true)}
        <!-- TODO(customer clarification, meeting notes A.7): "Departure diganti menjadi Port of
             Loading" cannot be applied literally here — bofEtd is a date ("Estimate Departure"),
             and Port of Loading is a place. Not renamed pending their answer on what they
             actually meant (see docs/bea-cukai-implementation-plan.md §3). -->
        ${bofFieldHtml('Estimate Departure', `<input type="text" id="bofEtd" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="bofOpenEtdPicker(this)" value="${p.etd ? pcEscapeHtml(p.etd) : ''}">`, true)}
        ${bofFieldHtml('Lay Can From', `<input type="text" id="bofLayCanFrom" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="pcOpenDatePicker(this)" value="${p.layCanFrom ? pcEscapeHtml(p.layCanFrom) : ''}">`, true)}
        ${bofFieldHtml('Lay Can To', `<input type="text" id="bofLayCanTo" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="bofOpenLayCanToPicker(this)" value="${p.layCanTo ? pcEscapeHtml(p.layCanTo) : ''}">`, true)}
      </div>
    </div>
  `;
}

function bofCargoSectionHtml() {
  const p = BOF_STATE.prefill || {};
  return `
    <div class="bo-card">
      <div class="bof-section-title">Cargo</div>
      <div class="ci-grid ci-grid-3col" style="margin-bottom:22px;">
        ${bofFieldHtml('Kind of Cargo', `<select id="bofKindOfCargo"><option value="">Pilih Cargo Type</option>${bofOptionsHtml(BOF_CARGO_TYPES, p.payloadType)}</select>`, true)}
        ${bofFieldHtml('Stowage Plan', bofMtInputHtml('bofStowagePlan', p.stowagePlan), true)}
        ${bofFieldHtml('Nomor PEB', `<input type="text" id="bofNomorPeb" value="${p.nomorPeb ? pcEscapeHtml(p.nomorPeb) : ''}">`)}
      </div>
      <div class="ci-grid ci-grid-4col">
        ${bofFieldHtml('Agent', `<select id="bofAgent"><option value="">Pilih Agent</option>${bofOptionsHtml(BOF_AGENTS, p.agent)}</select>`, true)}
        ${bofFieldHtml('Surveyor', `<select id="bofSurveyor"><option value="">Pilih Client</option>${bofOptionsHtml(BOF_SURVEYORS, p.surveyor)}</select>`, true)}
        ${bofFieldHtml('Voyage Number In', `<input type="text" id="bofVoyageIn" value="${p.voyageIn ? pcEscapeHtml(p.voyageIn) : ''}">`)}
        ${bofFieldHtml('Voyage Number Out', `<input type="text" id="bofVoyageOut" value="${p.voyageOut ? pcEscapeHtml(p.voyageOut) : ''}">`)}
      </div>
    </div>
  `;
}

function bofListFor(kind) {
  return kind === 'f3d' ? BOF_STATE.form3Ds : BOF_STATE.shippingInstructions;
}

function bofRowHtml(kind, row) {
  const isF3d = kind === 'f3d';
  return `
    <div class="bof-table-row">
      <div class="bof-prefixed-input"><input type="text" value="${pcEscapeHtml(row.value || '')}" oninput="bofUpdateRowValue('${kind}', ${row.id}, this.value)"></div>
      ${isF3d ? '' : `<input type="text" value="${pcEscapeHtml(row.consignee || '')}" placeholder="Consignee Party" oninput="bofUpdateRowField('${kind}', ${row.id}, 'consignee', this.value)">
      <input type="text" value="${pcEscapeHtml(row.notifyParty || '')}" placeholder="Notify Party" oninput="bofUpdateRowField('${kind}', ${row.id}, 'notifyParty', this.value)">`}
      <div class="bof-file-cell">
        ${row.fileName ? `
          <span class="bof-file-name"><span class="bof-file-badge">${pcEscapeHtml((row.fileName.split('.').pop() || '').toUpperCase())}</span>${pcEscapeHtml(row.fileName)}</span>
        ` : `<label class="bof-dropzone">Drop file or browse<input type="file" onchange="bofFileChange('${kind}', ${row.id}, this)"></label>`}
        <div class="bof-file-actions">
          ${row.fileName ? `<button type="button" class="doc-btn doc-btn-preview" title="Pratinjau" onclick="bofPreviewFile('${kind}', ${row.id})">${BO_PREVIEW_ICON}</button>` : ''}
          ${row.fileName ? `<button type="button" class="doc-btn doc-btn-download" title="Unduh" onclick="bofDownloadFile('${kind}', ${row.id})">⬇</button>` : ''}
          <button type="button" class="doc-btn doc-btn-delete" title="Hapus" onclick="bofRemoveRow('${kind}', ${row.id})"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
        </div>
      </div>
      ${isF3d ? `<div class="bof-valid-cell"><span class="status-pill status-pending">${pcEscapeHtml(row.valid)}</span></div>` : ''}
    </div>
  `;
}

function bofPlaceholderRowHtml(kind) {
  const isF3d = kind === 'f3d';
  return `
    <div class="bof-table-row placeholder">
      <div class="bof-prefixed-input"><input type="text" disabled></div>
      ${isF3d ? '' : `<input type="text" placeholder="Consignee Party" disabled>
      <input type="text" placeholder="Notify Party" disabled>`}
      <div class="bof-file-cell"><label class="bof-dropzone">Drop file or browse<input type="file" onchange="bofFileChange('${kind}', null, this)"></label></div>
      ${isF3d ? `<div class="bof-valid-cell">&mdash;</div>` : ''}
    </div>
  `;
}

function bofRowListHtml(kind) {
  const isF3d = kind === 'f3d';
  const rows = bofListFor(kind);
  const title = isF3d ? 'Form 3D' : 'Shipping Instructions';
  const numberLabel = isF3d ? 'Form 3D Number' : 'Shipping Instruction Number';
  const fileLabel = isF3d ? 'Form 3D File' : 'Shipping Instruction File';
  return `
    <div class="bo-card" id="${isF3d ? 'bofForm3dCard' : 'bofSiCard'}">
      <div class="bof-hint-row">
        <div class="bof-section-title" style="margin:0;">${title}</div>
        <button type="button" class="btn btn-outline bof-add-btn" onclick="bofAddRow('${kind}')">+ Add</button>
      </div>
      <div class="bof-table${isF3d ? ' has-valid' : ' has-si-extra'}">
        <div class="bof-table-head">
          <span>${numberLabel} <span class="req">*</span></span>
          ${isF3d ? '' : `<span>Consignee Party <span class="req">*</span></span><span>Notify Party <span class="req">*</span></span>`}
          <span>${fileLabel} <span class="req">*</span></span>
          ${isF3d ? `<span style="text-align:center;">Valid <span title="Divalidasi oleh Master User setelah dokumen diperiksa" style="cursor:help;">&#9432;</span></span>` : ''}
        </div>
        ${rows.map(row => bofRowHtml(kind, row)).join('')}
        ${bofPlaceholderRowHtml(kind)}
      </div>
    </div>
  `;
}

function bofRefreshRowList(kind) {
  const el = document.getElementById(kind === 'f3d' ? 'bofForm3dCard' : 'bofSiCard');
  if (el) el.outerHTML = bofRowListHtml(kind);
}

function bofAddRow(kind) {
  bofListFor(kind).push({ id: BOF_ID_SEQ++, value: '', consignee: '', notifyParty: '', file: null, fileName: '', valid: kind === 'f3d' ? 'Pending' : undefined });
  bofRefreshRowList(kind);
}

function bofRemoveRow(kind, id) {
  const list = bofListFor(kind);
  const idx = list.findIndex(r => r.id === id);
  if (idx !== -1) list.splice(idx, 1);
  bofRefreshRowList(kind);
}

function bofUpdateRowValue(kind, id, value) {
  const row = bofListFor(kind).find(r => r.id === id);
  if (row) row.value = value;
}

function bofUpdateRowField(kind, id, field, value) {
  const row = bofListFor(kind).find(r => r.id === id);
  if (row) row[field] = value;
}

function bofFileChange(kind, id, inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  if (id === null) {
    bofListFor(kind).push({ id: BOF_ID_SEQ++, value: '', consignee: '', notifyParty: '', file, fileName: file.name, valid: kind === 'f3d' ? 'Pending' : undefined });
    bofRefreshRowList(kind);
    return;
  }
  const row = bofListFor(kind).find(r => r.id === id);
  if (row) {
    row.file = file;
    row.fileName = file.name;
    bofRefreshRowList(kind);
  }
}

function bofClearFile(kind, id) {
  const row = bofListFor(kind).find(r => r.id === id);
  if (row) { row.file = null; row.fileName = ''; }
  bofRefreshRowList(kind);
}

function bofPreviewFile(kind, id) {
  const row = bofListFor(kind).find(r => r.id === id);
  if (!row) return;
  boOpenFilePreview({ file: row.file, storedFilename: row.storedFilename, fileName: row.fileName, title: kind === 'f3d' ? 'Form 3D' : 'Shipping Instruction' });
}

function bofDownloadFile(kind, id) {
  const row = bofListFor(kind).find(r => r.id === id);
  if (!row) return;
  if (row.file) {
    const url = URL.createObjectURL(row.file);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  if (row.storedFilename) {
    window.open(boFileUrl(row.storedFilename, row.fileName), '_blank');
  }
}

function bofVesselFormFieldsHtml(v) {
  const d = v || {};
  return `
    <div class="bo-card">
      <div class="bof-section-title">Ship Info</div>
      <div class="ci-grid ci-grid-4col" style="margin-bottom:22px;">
        ${bofFieldHtml('Nama Kapal', `<input type="text" id="bvfNamaKapal" value="${pcEscapeHtml(d.namaKapal || '')}"${d.namaKapal ? ' readonly' : ''}>`, true)}
        ${bofFieldHtml('GRT', bofNumberInputHtml('bvfGrt', d.grt || ''), true)}
        ${bofFieldHtml('Flag', bofCountrySelectHtml(d.flag), true)}
        ${bofFieldHtml('Kode IMO', `<input type="text" id="bvfKodeImo" value="${pcEscapeHtml(d.kodeImo || '')}">`, true)}
      </div>
      <div class="ci-grid ci-grid-4col" style="margin-bottom:22px;">
        ${bofFieldHtml('Tahun Dibuat', `<input type="number" id="bvfTahunDibuat" value="${pcEscapeHtml(d.tahunDibuat || '')}">`)}
        ${bofFieldHtml('Panjang Kapal (Meter)', bofNumberInputHtml('bvfPanjangKapal', d.panjangKapal || ''))}
        ${bofFieldHtml('Lebar Kapal (Meter)', bofNumberInputHtml('bvfLebarKapal', d.lebarKapal || ''))}
        ${bofFieldHtml('Draft Depan (Meter)', bofNumberInputHtml('bvfDraftDepan', d.draftDepan || ''))}
      </div>
      <div class="ci-grid ci-grid-4col">
        ${bofFieldHtml('Draft Belakang (Meter)', bofNumberInputHtml('bvfDraftBelakang', d.draftBelakang || ''))}
        ${bofFieldHtml('Call Sign', `<input type="text" id="bvfCallSign" value="${pcEscapeHtml(d.callSign || '')}">`)}
        ${bofFieldHtml('Deadweight Tonne (DWT)', bofNumberInputHtml('bvfDwt', d.dwt || ''))}
        <div></div>
      </div>
    </div>
  `;
}

function renderVesselForm(contentEl, editVesselName) {
  const editing = editVesselName ? (BOF_VESSEL_DATA[editVesselName] || { namaKapal: editVesselName }) : null;
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Vessel Form</h1>
      <div class="breadcrumb"><a class="bof-link" onclick="renderBookingSingleOrder(document.getElementById('content'))">Shipping Order / Reguler / Order Tunggal</a> <a class="bof-link" onclick="renderBookingOrderForm(document.getElementById('content'), null, true)">/ Tambah</a> <span class="current">/ ${editing ? 'Edit Vessel' : 'Tambah Vessel'}</span></div>
    </div>
    ${bofVesselFormFieldsHtml(editing)}
    <div class="ci-actions">
      <button type="button" class="btn btn-outline" onclick="renderBookingOrderForm(document.getElementById('content'), null, true)">Kembali</button>
      <button type="button" class="btn btn-simpan" onclick="bofSaveVessel()">Simpan</button>
    </div>
  `;
}

async function bofSaveVessel() {
  const namaKapal = document.getElementById('bvfNamaKapal').value.trim();
  const grt = bofUnformatNumber(document.getElementById('bvfGrt').value);
  const flag = document.getElementById('bofCountry').value.trim();
  const kodeImo = document.getElementById('bvfKodeImo').value.trim();
  if (!namaKapal || !grt || !flag || !kodeImo) {
    alert('Lengkapi Nama Kapal, GRT, Flag, dan Kode IMO terlebih dahulu.');
    return;
  }
  const payload = {
    namaKapal, grt, flag, kodeImo,
    tahunDibuat: document.getElementById('bvfTahunDibuat').value.trim(),
    panjangKapal: bofUnformatNumber(document.getElementById('bvfPanjangKapal').value),
    lebarKapal: bofUnformatNumber(document.getElementById('bvfLebarKapal').value),
    draftDepan: bofUnformatNumber(document.getElementById('bvfDraftDepan').value),
    draftBelakang: bofUnformatNumber(document.getElementById('bvfDraftBelakang').value),
    callSign: document.getElementById('bvfCallSign').value.trim(),
    dwt: bofUnformatNumber(document.getElementById('bvfDwt').value),
  };
  try {
    const res = await apiFetch(`${BO_API_BASE}/vessels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    if (!BOF_VESSELS.includes(namaKapal) && !BO_DATA.some(r => r.vessel === namaKapal)) {
      BOF_VESSELS.push(namaKapal);
    }
    BOF_VESSEL_GRT[namaKapal] = grt;
    BOF_VESSEL_DATA[namaKapal] = payload;
    await renderBookingOrderForm(document.getElementById('content'), null, true);
    const vesselSelect = document.getElementById('bofVessel');
    if (vesselSelect) vesselSelect.value = namaKapal;
    if (BOF_STATE.prefill) BOF_STATE.prefill.vessel = namaKapal;
    bofRefreshVesselEditBtn();
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan vessel: ' + err.message);
  }
}

// Snapshot the in-progress Booking Order fields so returning from the Vessel Form
// (Simpan or Kembali) re-renders the form with them instead of blank/original values.
function bofStashDraft() {
  if (!document.getElementById('bofBuyer')) return;
  BOF_STATE.prefill = { ...(BOF_STATE.prefill || {}), ...bofReadFormFields() };
}

function bofAddVessel() {
  bofStashDraft();
  renderVesselForm(document.getElementById('content'));
}

function bofEditVessel() {
  const namaKapal = document.getElementById('bofVessel')?.value;
  if (!namaKapal) return;
  bofStashDraft();
  renderVesselForm(document.getElementById('content'), namaKapal);
}

// Only Tanjung Santan exists as a Last Port today (per the customer's field changes,
// the old multi-port "+ Tambah Port" management screen was removed) — this list still
// comes from GET /loading-points so a future rename/re-code of that one point is a data
// change, not a code change.
const BOF_LOADING_POINTS = [];

async function boUploadFile(bookNumber, file) {
  const form = new FormData();
  form.append('file', file);
  const res = await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/upload`, { method: 'POST', body: form });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
  return res.json();
}

function boFileUrl(storedFilename, originalName) {
  let url = `${BO_API_BASE}/file/${storedFilename}`;
  if (originalName) url += `?name=${encodeURIComponent(originalName)}`;
  return withToken(scopedUrl(url));
}

// Inline (non-download) rendering of an uploaded file — used by the Master Chat
// module's Form 3D decision popup. Only PDFs/images render inside an <iframe>;
// other allowed types (.doc/.docx) can't be shown inline by the browser.
const BOF_INLINE_PREVIEW_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
function boFileIsInlinePreviewable(originalName) {
  const ext = (originalName || '').slice(originalName.lastIndexOf('.')).toLowerCase();
  return BOF_INLINE_PREVIEW_EXTENSIONS.has(ext);
}
function boFilePreviewUrl(storedFilename, originalName) {
  let url = `${BO_API_BASE}/file/${storedFilename}/preview`;
  if (originalName) url += `?name=${encodeURIComponent(originalName)}`;
  return withToken(scopedUrl(url));
}

// Pop-out previewer for Shipping Instruction / Form 3D / Time Sheet files. Takes
// either a not-yet-uploaded File (rendered via an object URL) or a stored upload.
function boOpenFilePreview({ file, storedFilename, fileName, title }) {
  const name = fileName || (file && file.name) || storedFilename || '';
  if (!boFileIsInlinePreviewable(name)) {
    alert('Pratinjau hanya tersedia untuk file PDF atau gambar.');
    return;
  }
  let url;
  if (file) url = URL.createObjectURL(file);
  else if (storedFilename) url = boFilePreviewUrl(storedFilename, fileName);
  else return;
  boCloseFilePreview();
  const overlay = document.createElement('div');
  overlay.className = 'doc-preview-overlay';
  overlay.id = 'boFilePreviewOverlay';
  if (file) overlay.dataset.objectUrl = url;
  overlay.onclick = (e) => { if (e.target === overlay) boCloseFilePreview(); };
  overlay.innerHTML = `
    <div class="doc-preview-card">
      <div class="doc-preview-head">
        <h2>Pratinjau ${pcEscapeHtml(title || 'Dokumen')}${name ? ` — ${pcEscapeHtml(name)}` : ''}</h2>
        <button class="doc-preview-close" onclick="boCloseFilePreview()" title="Tutup">&times;</button>
      </div>
      <div class="doc-preview-body">
        <iframe src="${url}${name.toLowerCase().endsWith('.pdf') ? '#view=FitH' : ''}"></iframe>
      </div>
      <div class="doc-preview-foot">
        <button class="doc-btn doc-btn-outline" onclick="boCloseFilePreview()">Tutup</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.addEventListener('keydown', boFilePreviewEscHandler);
}
function boFilePreviewEscHandler(e) {
  if (e.key === 'Escape') boCloseFilePreview();
}
function boCloseFilePreview() {
  const overlay = document.getElementById('boFilePreviewOverlay');
  if (overlay) {
    if (overlay.dataset.objectUrl) URL.revokeObjectURL(overlay.dataset.objectUrl);
    overlay.remove();
  }
  document.removeEventListener('keydown', boFilePreviewEscHandler);
}
const BO_PREVIEW_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';

async function bofUploadPendingRows(bookNumber, rows) {
  for (const row of rows) {
    if (row.file && !row.storedFilename) {
      const result = await boUploadFile(bookNumber, row.file);
      row.storedFilename = result.storedFilename;
      row.fileName = result.originalFilename;
    }
  }
}

function boSerializeRows(rows) {
  return rows.map(r => ({ id: r.id, value: r.value, consignee: r.consignee || '', notifyParty: r.notifyParty || '', fileName: r.fileName || '', storedFilename: r.storedFilename || null, valid: r.valid }));
}

function bofValidateRows(kind) {
  const isF3d = kind === 'f3d';
  const rows = bofListFor(kind);
  const label = isF3d ? 'Form 3D' : 'Shipping Instruction';
  if (!rows.length) return [`minimal 1 baris ${label}`];
  const missing = [];
  rows.forEach((row, i) => {
    if (!row.value || !row.value.trim()) missing.push(`${label} #${i + 1}: Number`);
    if (!isF3d && (!row.consignee || !row.consignee.trim())) missing.push(`${label} #${i + 1}: Consignee Party`);
    if (!isF3d && (!row.notifyParty || !row.notifyParty.trim())) missing.push(`${label} #${i + 1}: Notify Party`);
    if (!row.file && !row.storedFilename) missing.push(`${label} #${i + 1}: File`);
  });
  return missing;
}

function bofReadFormFields() {
  return {
    buyer: document.getElementById('bofBuyer').value.trim(),
    vessel: document.getElementById('bofVessel').value,
    eta: document.getElementById('bofEta').value.trim(),
    etd: document.getElementById('bofEtd').value.trim(),
    layCanFrom: document.getElementById('bofLayCanFrom').value.trim(),
    layCanTo: document.getElementById('bofLayCanTo').value.trim(),
    stowagePlan: bofUnformatNumber(document.getElementById('bofStowagePlan').value),
    scopeOfWork: 'LOADING',
    payloadType: document.getElementById('bofKindOfCargo').value,
    agent: document.getElementById('bofAgent').value,
    surveyor: document.getElementById('bofSurveyor').value,
    loadingPoint: document.getElementById('bofLoadingPoint').value,
    loadingPointCode: document.getElementById('bofLoadingPointCode').value,
    destinationPort: document.getElementById('bofShippingDestination').value.trim(),
    destinationPortCode: document.getElementById('bofDestinationPortCode').value.trim(),
    destinationNation: document.getElementById('bofCountry').value,
    vesselType: BOF_STATE.vesselType,
    nomorPeb: document.getElementById('bofNomorPeb').value.trim(),
    voyageIn: document.getElementById('bofVoyageIn').value.trim(),
    voyageOut: document.getElementById('bofVoyageOut').value.trim(),
  };
}

function bofValidateFields(f) {
  const missing = [];
  if (!f.buyer) missing.push('Buyer');
  if (!f.vessel) missing.push('Vessel');
  if (!f.vesselType) missing.push('Vessel Type');
  if (!f.loadingPoint) missing.push('Last Port');
  if (!f.loadingPointCode) missing.push('Last Port Code');
  if (!f.destinationNation) missing.push('Destination Country');
  if (!f.destinationPort) missing.push('Destination Port');
  if (!f.destinationPortCode) missing.push('Destination Port Code');
  if (!f.eta) missing.push('Estimate Arrival');
  if (!f.etd) missing.push('Estimate Departure');
  if (!f.layCanFrom) missing.push('Lay Can From');
  if (!f.layCanTo) missing.push('Lay Can To');
  if (!f.payloadType) missing.push('Kind of Cargo');
  if (!f.stowagePlan) missing.push('Stowage Plan');
  if (!f.agent) missing.push('Agent');
  if (!f.surveyor) missing.push('Surveyor');
  if (f.eta && f.etd && pcParseDateTime(f.etd) && pcParseDateTime(f.eta) && pcParseDateTime(f.etd).getTime() < pcParseDateTime(f.eta).getTime()) {
    missing.push('Estimate Departure harus setelah Estimate Arrival');
  }
  if (f.layCanFrom && f.layCanTo && pcParseDateTime(f.layCanFrom) && pcParseDateTime(f.layCanTo) && pcParseDateTime(f.layCanTo).getTime() < pcParseDateTime(f.layCanFrom).getTime()) {
    missing.push('Lay Can To harus setelah Lay Can From');
  }
  missing.push(...bofValidateRows('si'));
  return missing;
}

// Shared by Save (no validation, status stays EDITING) and Next Step (full validation,
// then advances to the Review page) — both always persist as EDITING, even when
// reopening a REJECTED order, so editing one explicitly moves it back to draft.
async function bofPersistDraft(f) {
  const editingRow = BOF_STATE.editingBookNumber ? boFindRow(BOF_STATE.editingBookNumber) : null;
  const bookNumber = editingRow ? editingRow.bookNumber : bofGenerateBookNumber(f.vessel);
  const createdAt = editingRow ? boRowDetail(editingRow).createdAt : bofFormatNow();

  await bofUploadPendingRows(bookNumber, BOF_STATE.shippingInstructions);
  await bofUploadPendingRows(bookNumber, BOF_STATE.form3Ds);

  const si = BOF_STATE.shippingInstructions[0] || null;
  const f3d = BOF_STATE.form3Ds[0] || null;

  const data = {
    bookNumber,
    createdAt,
    shipper: '',
    buyer: f.buyer,
    vessel: f.vessel,
    vesselGrt: BOF_VESSEL_GRT[f.vessel] || '',
    vesselLoa: '',
    vesselCategory: f.vesselType ? f.vesselType.toUpperCase() : '',
    surveyor: f.surveyor,
    shippingType: f.destinationNation ? (f.destinationNation !== 'Indonesia' ? 'INTERNATIONAL' : 'DOMESTIK') : '',
    loadingPoint: f.loadingPoint,
    loadingPointCode: f.loadingPointCode,
    destinationPort: f.destinationPort,
    destinationPortCode: f.destinationPortCode,
    destinationNation: f.destinationNation,
    eta: f.eta,
    etd: f.etd,
    layCanFrom: f.layCanFrom,
    layCanTo: f.layCanTo,
    cargoLoadingPlan: editingRow ? boRowDetail(editingRow).cargoLoadingPlan : '',
    stowagePlan: f.stowagePlan ? Number(f.stowagePlan).toFixed(2) : '',
    scopeOfWork: f.scopeOfWork,
    payloadType: f.payloadType,
    agent: f.agent,
    nomorPeb: f.nomorPeb,
    voyageIn: f.voyageIn,
    voyageOut: f.voyageOut,
    commencedLoading: '',
    loadingDuration: '0',
    siNumber: si ? si.value : '',
    siFileId: si ? si.id : null,
    f3dNumber: f3d ? f3d.value : '',
    f3dFileId: f3d ? f3d.id : null,
  };

  const payload = {
    bookNumber,
    status: 'EDITING',
    shippingType: data.shippingType,
    vessel: data.vessel,
    vesselType: data.vesselCategory,
    pbm: editingRow ? editingRow.pbm : '-',
    eta: data.eta,
    cargoLoadingPlan: data.cargoLoadingPlan,
    finalCargo: editingRow ? editingRow.finalCargo : '0.000',
    completedLoading: editingRow ? editingRow.completedLoading : '',
    joinCargo: editingRow ? editingRow.joinCargo : false,
    joinCargoCode: editingRow ? editingRow.joinCargoCode : '',
    detail: data,
    review: {
      partner: editingRow ? { ...boRowReview(editingRow).partner } : { craneType: '', pbm: '', floatingCrane: '' },
      surveyorPic: editingRow ? { ...boRowReview(editingRow).surveyorPic } : { name: '', contact: '', draftAwalDepan: '', draftAwalBelakang: '' },
      barges: editingRow ? boRowReview(editingRow).barges.map(b => ({ ...b })) : [],
      shippingInstructions: boSerializeRows(BOF_STATE.shippingInstructions),
      form3Ds: boSerializeRows(BOF_STATE.form3Ds),
      vesselType: f.vesselType,
    },
  };

  const res = editingRow
    ? await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    : await apiFetch(BO_API_BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
  const savedRow = await res.json();
  if (editingRow) {
    Object.assign(editingRow, savedRow);
  } else {
    BO_DATA.unshift(savedRow);
  }
  BOF_STATE.editingBookNumber = savedRow.bookNumber;
  return savedRow;
}

// Partial draft save: no required-field check, stays on the Edit form.
async function bofSave() {
  const f = bofReadFormFields();
  let savedRow;
  try {
    savedRow = await bofPersistDraft(f);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan booking order: ' + err.message);
    return;
  }
  alertDismissible(`Booking Order ${savedRow.bookNumber} disimpan sebagai draft.`, 'booking-order-draft-save');
}

async function bofNextStep() {
  const f = bofReadFormFields();
  const missing = bofValidateFields(f);
  if (missing.length) {
    alert('Lengkapi field berikut terlebih dahulu:\n- ' + missing.join('\n- '));
    return;
  }

  let savedRow;
  try {
    savedRow = await bofPersistDraft(f);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan booking order: ' + err.message);
    return;
  }
  BOR_STATE.bookNumber = savedRow.bookNumber;
  BOR_STATE.createdAt = savedRow.detail.createdAt;
  BOR_STATE.data = savedRow.detail;
  BOR_STATE.status = savedRow.status;
  BOR_STATE.partner = { ...savedRow.review.partner };
  BOR_STATE.surveyorPic = { ...savedRow.review.surveyorPic };
  BOR_STATE.barges = (savedRow.review.barges || []).map(b => ({ ...b }));
  BOR_STATE.form3Ds = (savedRow.review.form3Ds || []).map(f => ({ ...f }));
  renderBookingOrderReview(document.getElementById('content'));
}

function boFindRow(bookNumber) {
  return BO_DATA.find(r => r.bookNumber === bookNumber);
}

// Shipper clicks a decision notification (approved/rejected) → jump to Order
// Tunggal and open that booking's review page, mirroring masterOpenNotifBooking.
async function customerOpenNotifBooking(bookNumber) {
  document.getElementById('notifPanel')?.classList.remove('open');
  if (!bookNumber) return;
  document.querySelectorAll('.nav-item, .subitem').forEach(i => i.classList.toggle('active', i.dataset.page === 'booking-single-order'));
  await renderBookingSingleOrder(document.getElementById('content'));
  if (boFindRow(bookNumber)) boEditReview(bookNumber);
}

// Master-mode Aksi button: jump straight to the read-only order detail
// instead of the editable review page.
function boMasterView(bookNumber) {
  const row = boFindRow(bookNumber);
  if (!row) return;

  const d = boRowDetail(row);
  const review = boRowReview(row);
  BOR_STATE.bookNumber = row.bookNumber;
  BOR_STATE.createdAt = d.createdAt;
  BOR_STATE.status = row.status;
  BOR_STATE.data = { ...d };
  BOR_STATE.partner = { ...review.partner };
  BOR_STATE.surveyorPic = { ...review.surveyorPic };
  BOR_STATE.barges = review.barges.map(b => ({ ...b }));
  BOR_STATE.form3Ds = review.form3Ds.map(f => ({ ...f }));
  // Lets borSendDecision() re-render back into this read-only view after a decision
  // instead of hardcoding the navigation path in borSendDecision().
  BOR_STATE.masterRefresh = () => boMasterView(bookNumber);

  const customer = MASTER_CUSTOMERS_CACHE.find(c => c.id === MASTER_VIEW_CUSTOMER_ID);
  const customerName = customer ? customer.name : '';
  const safeName = customerName.replace(/'/g, "\\'");

  const contentEl = document.getElementById('content');
  contentEl.innerHTML = `
    <div class="page-head">
      <div class="breadcrumb"><a href="#" onclick="masterDrillInto(${MASTER_VIEW_CUSTOMER_ID}, '${safeName}', 'booking-order'); return false;">Shipper / ${pcEscapeHtml(customerName)}</a> <span class="current">/ ${pcEscapeHtml(row.bookNumber)}</span></div>
    </div>
    <div class="master-readonly-banner">Hanya baca — melihat ${pcEscapeHtml(customerName)} sebagai Master</div>
    <div id="boMasterViewContent"></div>
  `;

  const detailEl = document.getElementById('boMasterViewContent');
  renderBookingOrderReview(detailEl);
  detailEl.querySelectorAll('button, input, textarea, select').forEach(el => {
    // .bor-master-action: Approve/Reject + Percakapan input — Master's one write
    // exception (docs/adr/0006...) stays enabled even though everything else here is read-only.
    if (el.closest('.bor-doc-row') || el.closest('.bor-master-action') || el.classList.contains('bor-print-btn')) return;
    el.disabled = true;
  });
  // renderBookingOrderReview() resets detailEl's own scrollTop, but detailEl is a
  // plain nested div — #content is the actual scrolling element, so reset that too.
  contentEl.scrollTop = 0;
}

async function boCancelRow(bookNumber) {
  if (!(await confirm(`Batalkan Booking Order ${bookNumber}?`))) return;
  try {
    const res = await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/cancel`, { method: 'POST' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const updated = await res.json();
    const row = boFindRow(bookNumber);
    if (row) Object.assign(row, updated);
    renderBookingSingleOrder(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal membatalkan: ' + err.message);
  }
}

function boRowDetail(row) {
  if (!row.detail) {
    row.detail = {
      bookNumber: row.bookNumber, createdAt: '', shipper: '', vessel: row.vessel, vesselGrt: '', vesselLoa: '',
      vesselCategory: row.vesselType, surveyor: '', shippingType: row.shippingType, loadingPoint: '',
      loadingPointCode: '', destinationPort: '', destinationPortCode: '', destinationNation: '', eta: row.eta, etd: '',
      cargoLoadingPlan: row.cargoLoadingPlan, stowagePlan: '', scopeOfWork: '', payloadType: '',
      agent: '', nomorPeb: '', voyageIn: '', voyageOut: '', commencedLoading: row.completedLoading || '',
      loadingDuration: '0', siNumber: '', siFileId: null, f3dNumber: '', f3dFileId: null,
    };
  }
  return row.detail;
}

function boRowReview(row) {
  if (!row.review) {
    row.review = {
      partner: { craneType: '', pbm: '', floatingCrane: '' },
      surveyorPic: { name: '', contact: '', draftAwalDepan: '', draftAwalBelakang: '' },
      barges: [],
      shippingInstructions: [],
      form3Ds: [],
      vesselType: row.vesselType || '',
    };
  }
  // Rows saved with an empty/partial review JSON (e.g. seeded demo orders) miss these keys.
  const r = row.review;
  r.partner = r.partner || { craneType: '', pbm: '', floatingCrane: '' };
  r.surveyorPic = r.surveyorPic || { name: '', contact: '', draftAwalDepan: '', draftAwalBelakang: '' };
  r.barges = r.barges || [];
  r.shippingInstructions = r.shippingInstructions || [];
  r.form3Ds = r.form3Ds || [];
  return r;
}

function borSyncRowSnapshot() {
  const row = boFindRow(BOR_STATE.bookNumber);
  if (!row) return;
  row.review = {
    ...boRowReview(row),
    partner: { ...BOR_STATE.partner },
    surveyorPic: { ...BOR_STATE.surveyorPic },
    barges: BOR_STATE.barges.map(b => ({ ...b })),
    form3Ds: BOR_STATE.form3Ds.map(f => ({ ...f })),
  };
  borUpdateDirtyUi();
}

function bofGenerateBookNumber(vesselName) {
  const d = new Date();
  const yyyymm = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const name = (vesselName || '').replace(/^M\.?\s*V\.?\s*/i, '').trim();
  const first = name.split(/\s+/)[0] || '';
  const code = first.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'VESSEL';
  const base = `BK-${yyyymm}-${code}`;
  const prefix = `${base}-`;
  let maxSeq = 0;
  BO_DATA.forEach(row => {
    if (!row.bookNumber || !row.bookNumber.startsWith(prefix)) return;
    const n = parseInt(row.bookNumber.slice(prefix.length), 10);
    if (!isNaN(n) && n > maxSeq) maxSeq = n;
  });
  const seq = String(maxSeq + 1).padStart(2, '0');
  return `${base}-${seq}`;
}

function bofFormatNow() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// --- Booking Order Review ---

const BOR_STATE = {
  bookNumber: '',
  createdAt: '',
  status: 'EDITING',
  data: null,
  partner: { craneType: '', pbm: '', floatingCrane: '' },
  surveyorPic: { name: '', contact: '', draftAwalDepan: '', draftAwalBelakang: '' },
  barges: [],
  form3Ds: [],
  // Deep copy of partner/surveyorPic/barges/form3Ds as last loaded/saved — the
  // baseline for Revert Changes and the dirty check that gates Save/Submit on an
  // APPROVED order.
  pristine: null,
};

// Shipper may edit the Review page while EDITING, REQUESTED, APPROVED or REJECTED.
// Saving any edit drops the order back to EDITING (Submit Request re-sends
// REQUESTED), so an APPROVED order must go through Master's decision again once
// changed. REJECTED is editable so the Shipper can re-upload Form 3D right away.
function borCanEdit() {
  return !MASTER_VIEW_CUSTOMER_ID && ['EDITING', 'REQUESTED', 'APPROVED', 'REJECTED'].includes(BOR_STATE.status);
}

function borEditableState() {
  return {
    partner: BOR_STATE.partner,
    surveyorPic: BOR_STATE.surveyorPic,
    barges: BOR_STATE.barges,
    form3Ds: BOR_STATE.form3Ds,
  };
}

function borEditableKey(st) {
  return JSON.stringify({
    partner: st.partner,
    surveyorPic: st.surveyorPic,
    barges: borSerializeBarges(st.barges),
    form3Ds: boSerializeRows(st.form3Ds),
  });
}

function borTakePristine() {
  BOR_STATE.pristine = structuredClone(borEditableState());
}

// Only Form 3D edits need Master's approval again on an APPROVED order; Barge
// Schedule / Partner / Surveyor edits keep it APPROVED (see borPersistOrder).
function borForm3dDirty() {
  return !!BOR_STATE.pristine
    && JSON.stringify(boSerializeRows(BOR_STATE.pristine.form3Ds)) !== JSON.stringify(boSerializeRows(BOR_STATE.form3Ds));
}

function borIsDirty() {
  return !!BOR_STATE.pristine && borEditableKey(BOR_STATE.pristine) !== borEditableKey(borEditableState());
}

// Enable/disable the footer buttons in place (no re-render, so a focused input
// elsewhere on the page keeps its focus while typing).
function borUpdateDirtyUi() {
  const dirty = borIsDirty();
  const revert = document.getElementById('borRevertBtn');
  if (revert) revert.disabled = !dirty;
  const save = document.getElementById('borSaveBtn');
  if (save) save.disabled = BOR_STATE.status === 'APPROVED' && !dirty;
  const submit = document.getElementById('borSubmitBtn');
  if (submit) submit.disabled = BOR_STATE.status === 'APPROVED' && !borForm3dDirty();
}

// Unsaved Review edits are discarded (not carried into the Edit form): borSyncRowSnapshot
// mirrors them onto the in-memory row, which the Edit form would otherwise pick up.
async function borBackToEditForm() {
  if (borIsDirty()) {
    if (!(await confirm('Perubahan di halaman ini belum disimpan dan akan dibatalkan. Lanjutkan?'))) return;
    borRestorePristine();
  }
  boEditForm(BOR_STATE.bookNumber);
}

function borRestorePristine() {
  const p = structuredClone(BOR_STATE.pristine);
  BOR_STATE.partner = p.partner;
  BOR_STATE.surveyorPic = p.surveyorPic;
  BOR_STATE.barges = p.barges;
  BOR_STATE.form3Ds = p.form3Ds;
  borSyncRowSnapshot();
}

async function borRevertChanges() {
  if (!borIsDirty()) return;
  if (!(await confirm('Batalkan semua perubahan yang belum disimpan?'))) return;
  borRestorePristine();
  const contentEl = document.getElementById('content');
  const scrollTop = contentEl.scrollTop;
  renderBookingOrderReview(contentEl);
  contentEl.scrollTop = scrollTop;
}

function borVal(v, mono) {
  const empty = v === undefined || v === null || v === '';
  if (empty) return `<span class="bor-value-empty">&mdash;</span>`;
  return `<span${mono ? ' class="bor-mono"' : ''}>${pcEscapeHtml(String(v))}</span>`;
}

function borThousands(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function borMtVal(v) {
  if (v === undefined || v === null || v === '') return `<span class="bor-value-empty">&mdash;</span>`;
  return `<span class="bor-mono">${pcEscapeHtml(String(v))}</span><span class="bor-unit">MT</span>`;
}

function borCell(label, valueHtml, opts = {}) {
  const style = opts.noBorderRight ? ' style="border-right:none;"' : '';
  return `<div class="bor-cell"${style}><div class="bor-label">${pcEscapeHtml(label)}</div><div class="bor-value">${valueHtml}</div></div>`;
}

function borHeaderHtml(d) {
  const aktualSum = BOR_STATE.barges.reduce((s, b) => s + (Number(b.aktual) || 0), 0);
  return `
    <div class="bor-header-spacer"></div>
    <div class="bor-header">
      <div class="bor-header-left">
        <div class="bor-eyebrow">BOOKING ORDER</div>
        <div class="bor-booking-number">${pcEscapeHtml(d.bookNumber)}</div>
        <div class="bor-created">Created ${pcEscapeHtml(d.createdAt)}</div>
      </div>
      <div class="bor-header-right">
        <div class="bor-header-stat">
          <div class="bor-header-stat-label">TOTAL CARGO AKTUAL</div>
          <div class="bor-header-stat-value">${borThousands(aktualSum)}<span class="bor-unit-light">MT</span></div>
        </div>
        <div class="bor-header-divider"></div>
        <div class="bor-header-stat">
          <div class="bor-header-stat-label">STATUS</div>
          <span class="bor-status-pill"><span class="bor-status-dot"></span>${pcEscapeHtml(boStatusText(BOR_STATE.status))}</span>
        </div>
        <button type="button" class="bor-print-btn" title="Cetak Booking Order" onclick="borPrintDocument()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          Print
        </button>
      </div>
    </div>
  `;
}

function borPrintDocumentHtml(d) {
  const aktualSum = BOR_STATE.barges.reduce((s, b) => s + (Number(b.aktual) || 0), 0);
  const pic = BOR_STATE.surveyorPic;
  const partner = BOR_STATE.partner;

  return `
    <div class="bor-print-doc">
      <div class="bor-print-header">
        <img src="${PDP_LOGO_IMG}" alt="PDP" class="bor-print-logo">
        <div class="bor-print-header-text">
          <h1>Booking Order</h1>
        </div>
      </div>
      <div class="bor-print-meta">
        ${borPrintMetaRow('Nomor Booking', d.bookNumber)}
        ${borPrintMetaRow('Status', BOR_STATE.status)}
        ${borPrintMetaRow('Dibuat', d.createdAt)}
        ${borPrintMetaRow('Total Kargo', `${borThousands(d.cargoLoadingPlan)} MT`)}
        ${borPrintMetaRow('Dicetak', new Date().toLocaleString())}
      </div>

      <div class="bor-print-section-title">Parties &amp; Vessel</div>
      <div class="bor-print-grid">
        ${borPrintCell('Buyer', d.buyer)}
        ${borPrintCell('Vessel', d.vessel)}
        ${borPrintCell('Vessel Category', d.vesselCategory)}
        ${borPrintCell('Surveyor', d.surveyor)}
        ${borPrintCell('Agent', d.agent)}
        ${borPrintCell('Voyage Number In', d.voyageIn)}
        ${borPrintCell('Voyage Number Out', d.voyageOut)}
      </div>

      <div class="bor-print-section-title">Route</div>
      <div class="bor-print-grid">
        ${borPrintCell('Last Port', d.loadingPoint)}
        ${borPrintCell('Last Port Code', d.loadingPointCode)}
        ${borPrintCell('Destination Port', d.destinationPort)}
        ${borPrintCell('Destination Port Code', d.destinationPortCode)}
        ${borPrintCell('Destination Country', d.destinationNation)}
        ${borPrintCell('Nomor PEB', d.nomorPeb)}
      </div>

      <div class="bor-print-section-title">Schedule &amp; Cargo</div>
      <div class="bor-print-grid">
        ${borPrintCell('Shipping Type', d.shippingType)}
        ${borPrintCell('Cargo Type', d.payloadType)}
        ${borPrintCell('Stowage Plan', d.stowagePlan ? `${borThousands(d.stowagePlan)} MT` : '')}
        ${borPrintCell('ETA', d.eta)}
        ${borPrintCell('ETD', d.etd)}
        ${borPrintCell('Laycan From', d.layCanFrom)}
        ${borPrintCell('Laycan To', d.layCanTo)}
      </div>

      <div class="bor-print-section-title">Surveyor On Boat</div>
      <div class="bor-print-grid">
        ${borPrintCell('Company', d.surveyor)}
        ${borPrintCell('PIC Name', pic.name)}
        ${borPrintCell('PIC Contact', pic.contact)}
        ${borPrintCell('Draft Awal Depan (M)', pic.draftAwalDepan)}
        ${borPrintCell('Draft Awal Belakang (M)', pic.draftAwalBelakang)}
      </div>

      <div class="bor-print-section-title">Partner Assignment</div>
      <div class="bor-print-grid">
        ${borPrintCell('Crane Type', partner.craneType)}
        ${borPrintCell(partner.craneType || 'Floating Crane / Floating Loading Facility', partner.floatingCrane)}
        ${borPrintCell('PBM', partner.pbm)}
      </div>

      <div class="bor-print-section-title">Barge Schedule</div>
      <table class="bor-print-table">
        <thead>
          <tr>
            <th>Tugboat</th><th>Barge</th><th>Loading Jetty</th><th>ETD from Jetty</th><th>ETA to MV</th>
            <th>Actual Time to MV</th><th>Commence Discharge</th><th>Complete Discharge</th><th>Cargo Aktual</th>
          </tr>
        </thead>
        <tbody>
          ${BOR_STATE.barges.length ? BOR_STATE.barges.map(b => `
            <tr>
              <td>${pcEscapeHtml(borTugLabel(b.tug))}</td>
              <td>${pcEscapeHtml(borBargeLabel(b.barge))}</td>
              <td>${b.dep ? pcEscapeHtml(b.dep) : '-'}</td>
              <td>${pcEscapeHtml(b.date || '-')}</td>
              <td>${pcEscapeHtml(b.eta || '-')}</td>
              <td>${pcEscapeHtml(b.actualEta || '-')}</td>
              <td>${pcEscapeHtml(b.commenceDischarge || '-')}</td>
              <td>${pcEscapeHtml(b.completeDischarge || '-')}</td>
              <td>${borThousands(b.aktual)}</td>
            </tr>
          `).join('') : `<tr><td colspan="9">No barge trips added yet.</td></tr>`}
        </tbody>
      </table>

      <div class="bor-print-total-cargo">
        <span>Total Cargo Aktual</span>
        <b>${borThousands(aktualSum)} MT</b>
      </div>
    </div>
  `;
}

function borPrintMetaRow(label, value) {
  return `<div><span>${pcEscapeHtml(label)}</span><b>${value ? pcEscapeHtml(String(value)) : '-'}</b></div>`;
}

function borPrintCell(label, value) {
  return `<div class="bor-print-cell"><div class="bor-print-label">${pcEscapeHtml(label)}</div><div class="bor-print-value">${value ? pcEscapeHtml(String(value)) : '-'}</div></div>`;
}

function borPrintDocument() {
  const d = BOR_STATE.data;
  if (!d) return;
  const el = pdpPrintArea('borPrintArea');
  if (!el) return;
  el.innerHTML = borPrintDocumentHtml(d);
  pdpSetPrintTitle('Booking Order', d.bookNumber, d.vessel);
  const logo = el.querySelector('.bor-print-logo');
  if (logo && !logo.complete) {
    logo.addEventListener('load', () => window.print(), { once: true });
    logo.addEventListener('error', () => window.print(), { once: true });
  } else {
    window.print();
  }
}

function borDetailGridHtml(d) {
  return `
    <div class="bor-card">
      <div class="bor-detail-grid">
        <div class="bor-group-header">PARTIES &amp; VESSEL</div>
        ${borCell('Buyer', borVal(d.buyer))}
        ${borCell('Vessel', borVal(d.vessel))}
        ${borCell('Vessel Category', `<span class="bor-chip">${pcEscapeHtml(d.vesselCategory)}</span>`)}
        ${borCell('Surveyor', borVal(d.surveyor), { noBorderRight: true })}
        ${borCell('Agent', borVal(d.agent))}
        ${borCell('Voyage Number In', borVal(d.voyageIn))}
        ${borCell('Voyage Number Out', borVal(d.voyageOut), { noBorderRight: true })}

        <div class="bor-group-header">ROUTE</div>
        ${borCell('Last Port', borVal(d.loadingPoint))}
        ${borCell('Last Port Code', borVal(d.loadingPointCode))}
        ${borCell('Destination Port', borVal(d.destinationPort))}
        ${borCell('Destination Port Code', borVal(d.destinationPortCode), { noBorderRight: true })}
        ${borCell('Destination Country', borVal(d.destinationNation))}
        ${borCell('Nomor PEB', borVal(d.nomorPeb))}

        <div class="bor-group-header">SCHEDULE &amp; CARGO</div>
        ${borCell('Shipping Type', borVal(d.shippingType))}
        ${borCell('Cargo Type', borVal(d.payloadType))}
        ${borCell('Stowage Plan', borMtVal(d.stowagePlan))}
        ${borCell('ETA', borVal(d.eta, true), { noBorderRight: true })}
        ${borCell('ETD', borVal(d.etd, true))}
        ${borCell('Laycan From', borVal(d.layCanFrom, true))}
        ${borCell('Laycan To', borVal(d.layCanTo, true), { noBorderRight: true })}

        <div class="bor-group-header">DOCUMENTS</div>
        <div class="bor-doc-row">
          <div>
            <div class="bor-label">Shipping Instruction Number</div>
            <div class="bor-value bor-mono" style="margin-top:7px;">${pcEscapeHtml(d.siNumber)}</div>
          </div>
          <div class="bor-doc-actions">
            <button type="button" class="bor-btn bor-btn-outline" onclick="borPreviewSi()">Preview</button>
            <button type="button" class="bor-btn bor-btn-outline" onclick="borDownloadSi()">&darr; Download</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function borCurrentSi() {
  const row = boFindRow(BOR_STATE.bookNumber);
  const review = row ? boRowReview(row) : null;
  return review && BOR_STATE.data.siFileId != null
    ? review.shippingInstructions.find(r => r.id === BOR_STATE.data.siFileId)
    : null;
}

function borPreviewSi() {
  const si = borCurrentSi();
  if (si && si.storedFilename) {
    boOpenFilePreview({ storedFilename: si.storedFilename, fileName: si.fileName, title: 'Shipping Instruction' });
  } else {
    alert('Belum ada file Shipping Instruction yang diunggah.');
  }
}

function borDownloadSi() {
  const si = borCurrentSi();
  if (si && si.storedFilename) {
    window.open(boFileUrl(si.storedFilename, si.fileName), '_blank');
  } else {
    alert('Belum ada file Shipping Instruction yang diunggah.');
  }
}

function borSurveyorCardHtml(d) {
  return `
    <div class="bor-card">
      <div class="bor-panel-title-row"><div class="bor-panel-title">Surveyor On Boat</div></div>
      <div class="bor-surveyor-grid">
        <div class="bor-th">Company</div><div class="bor-th">PIC Name</div><div class="bor-th">PIC Contact</div>
        <div class="bor-th">Draft Awal Depan (M)</div><div class="bor-th">Draft Awal Belakang (M)</div>
        <div class="bor-td">${borVal(d.surveyor)}</div>
        <div class="bor-td">${borVal(BOR_STATE.surveyorPic.name)}</div>
        <div class="bor-td">${borVal(BOR_STATE.surveyorPic.contact)}</div>
        <div class="bor-td">${borVal(BOR_STATE.surveyorPic.draftAwalDepan)}</div>
        <div class="bor-td">${borVal(BOR_STATE.surveyorPic.draftAwalBelakang)}</div>
      </div>
    </div>
  `;
}

const BOR_CRANE_TYPES = ['Floating Loading Facility', 'Floating Crane'];
const BOR_PBM_LIST = ['PT. PERUSAHAAN BONGKAR MUAT PUTRALINTAS MANDIRITAMA', 'PT. SURJA KARJA MARUBHENI (SUKAMARU)', 'PT MAESTRO LOGISTIC SAMBOJA'];
const BOR_FC_LIST = ['PT IMC PELITA LOGISTIK', 'PT Pelayaran Sinar Shipping Indonesia', 'WHS Maritime Investments'];
const BOR_LF_LIST = BOR_FC_LIST;

function borPartnerOptionsHtml(list, selected) {
  return list.map(v => `<option value="${pcEscapeHtml(v)}"${v === selected ? ' selected' : ''}>${pcEscapeHtml(v)}</option>`).join('');
}

function borClearableSelectHtml(key, list, placeholder, value) {
  return `
    <div style="display:flex;gap:6px;">
      <select class="bor-select" onchange="borSetPartner('${key}', this.value)">
        <option value="">${pcEscapeHtml(placeholder)}</option>
        ${borPartnerOptionsHtml(list, value)}
      </select>
      ${value ? `<button type="button" class="bor-clearable-x" title="Hapus" onclick="borClearPartner('${key}')" style="border:1px solid #cfd6de;border-radius:8px;width:38px;height:38px;flex-shrink:0;">&#10005;</button>` : ''}
    </div>
  `;
}

function borPartnerCardHtml() {
  const p = BOR_STATE.partner;
  const craneList = p.craneType === 'Floating Loading Facility' ? BOR_LF_LIST : BOR_FC_LIST;
  const craneLabel = p.craneType || 'Floating Crane / Floating Loading Facility';
  return `
    <div class="bor-card" id="borPartnerCard">
      <div class="bor-panel-title-row">
        <div><span class="bor-panel-title">Partner Assignment</span></div>
      </div>
      <div class="bor-form-body">
        <div class="bor-form-field">
          <label>Crane Type</label>
          ${borClearableSelectHtml('craneType', BOR_CRANE_TYPES, 'Pilih Crane Type', p.craneType)}
        </div>
        <div class="bor-form-field">
          <label>PBM</label>
          ${borClearableSelectHtml('pbm', BOR_PBM_LIST, 'Pilih PBM', p.pbm)}
        </div>
        ${!p.craneType ? '' : `
        <div class="bor-form-field">
          <label>${craneLabel}</label>
          ${borClearableSelectHtml('floatingCrane', craneList, `Pilih ${craneLabel}`, p.floatingCrane)}
        </div>`}
      </div>
    </div>
  `;
}

function borSetPartner(key, value) {
  BOR_STATE.partner[key] = value;
  borSyncRowSnapshot();
  const card = document.getElementById('borPartnerCard');
  if (card) card.outerHTML = borPartnerCardHtml();
}

function borClearPartner(key) {
  BOR_STATE.partner[key] = '';
  borSyncRowSnapshot();
  const card = document.getElementById('borPartnerCard');
  if (card) card.outerHTML = borPartnerCardHtml();
}

function borBargeHeaderHtml() {
  return `
    <div class="bor-th">Tugboat Name</div>
    <div class="bor-th">Barge Name</div>
    <div class="bor-th">Loading Jetty</div>
    <div class="bor-th">ETD from Jetty</div>
    <div class="bor-th">ETA to MV</div>
    <div class="bor-th">Actual Time to MV</div>
    <div class="bor-th">Commence Discharge</div>
    <div class="bor-th">Complete Discharge</div>
    <div class="bor-th" style="justify-content:flex-end;display:flex;">Cargo Aktual</div>
    <div class="bor-th" style="text-align:center;">LHV</div>
    <div class="bor-th" style="text-align:center;">DS</div>
    <div class="bor-th" style="text-align:center;">SK</div>
    <div class="bor-th" style="text-align:center;">SKAB</div>
    <div class="bor-th"></div>
  `;
}

function borBargeRowHtml(b, i) {
  const even = i % 2 === 1;
  // Once EDITING is over (submitted), the trip itself is frozen — Cargo Aktual and
  // LHV/Draft Survey stay editable via borEditBarge's restricted modal (loading is
  // still ongoing), but the trip can no longer be removed.
  const canRemove = !MASTER_VIEW_CUSTOMER_ID && BOR_STATE.status === 'EDITING';
  // renderBookingOrderReview() disables every button/input on this page once status
  // leaves EDITING (read-only pending decision / terminal) — bor-allow-post-submit is
  // this row's escape hatch from that pass, same pattern as .bor-master-action, but
  // only while the status is one borSaveBargeRestricted's backend route accepts.
  const editExempt = !MASTER_VIEW_CUSTOMER_ID && (BOR_STATE.status === 'REQUESTED' || BOR_STATE.status === 'APPROVED');
  return `
    <div class="${even ? 'bor-barge-row-even' : ''}" style="display:contents;">
      <div class="bor-td bor-td-tugboat">${pcEscapeHtml(borTugLabel(b.tug))}</div>
      <div class="bor-td">${pcEscapeHtml(borBargeLabel(b.barge))}</div>
      <div class="bor-td">${b.dep ? pcEscapeHtml(b.dep) : '<span class="bor-empty-dash">&mdash;</span>'}</div>
      <div class="bor-td bor-td-mono">${pcEscapeHtml(b.date)}</div>
      <div class="bor-td bor-td-mono">${pcEscapeHtml(b.eta)}</div>
      ${['actualEta', 'commenceDischarge', 'completeDischarge'].map(k => `<div class="bor-td bor-td-mono">${b[k] ? pcEscapeHtml(b[k]) : '<span class="bor-empty-dash">&mdash;</span>'}</div>`).join('')}
      <div class="bor-td bor-td-plan">${borThousands(b.aktual)}</div>
      <div class="bor-td bor-td-center">${b.lhv ?`<span class="bor-download" style="cursor:pointer;" title="Unduh LHV" onclick="borDownloadBargeFile(${i},'lhv')">&darr;</span>` : `<span class="bor-empty-dash">&mdash;</span>`}</div>
      <div class="bor-td bor-td-center">${b.coa ? `<span class="bor-download" style="cursor:pointer;" title="Unduh COA" onclick="borDownloadBargeFile(${i},'coa')">&darr;</span>` : `<span class="bor-empty-dash">&mdash;</span>`}</div>
      <div class="bor-td bor-td-center">${b.sk ? `<span class="bor-download" style="cursor:pointer;" title="Unduh SK" onclick="borDownloadBargeFile(${i},'sk')">&darr;</span>` : `<span class="bor-empty-dash">&mdash;</span>`}</div>
      <div class="bor-td bor-td-center">${b.skab ? `<span class="bor-download" style="cursor:pointer;" title="Unduh SKAB" onclick="borDownloadBargeFile(${i},'skab')">&darr;</span>` : `<span class="bor-empty-dash">&mdash;</span>`}</div>
      <div class="bor-td bor-actions-cell${editExempt ? ' bor-allow-post-submit' : ''}">
        <button type="button" class="bor-btn bor-btn-outline bor-btn-small" onclick="borEditBarge(${i})">Edit</button>
        ${canRemove ? `<button type="button" class="bor-btn bor-btn-danger-outline bor-btn-small" onclick="borRemoveBarge(${i})">Remove</button>` : ''}
      </div>
    </div>
  `;
}

// Vessel actual arrival (above Barge Schedule) / actual departure (below Dokumen PEB):
// calendar + time pickers saved immediately via PUT /:bookNumber/actual-times, not with
// the page's Save button (a Save would drop an approved order back to EDITING).
// bor-allow-post-submit keeps the input live after the order leaves EDITING.
function borActualTimeCardHtml(field, title) {
  const row = boFindRow(BOR_STATE.bookNumber);
  const value = (row && boRowReview(row)[field]) || '';
  const editable = !MASTER_VIEW_CUSTOMER_ID && ['EDITING', 'REQUESTED', 'APPROVED', 'REJECTED'].includes(BOR_STATE.status);
  return `
    <div class="bor-card${editable ? ' bor-allow-post-submit' : ''}">
      <div class="bor-panel-title-row"><div class="bor-panel-title">${pcEscapeHtml(title)}</div></div>
      <div style="padding:16px 18px;max-width:320px;">
        <input type="datetime-local" class="bor-select" value="${pcEscapeHtml(value)}"
          ${editable ? `onchange="borSaveActualTime('${field}', this)"` : 'disabled'}>
      </div>
    </div>
  `;
}

async function borSaveActualTime(field, input) {
  const bookNumber = BOR_STATE.bookNumber;
  const row = boFindRow(bookNumber);
  const previous = (row && boRowReview(row)[field]) || '';
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/actual-times`), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [field]: input.value }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const updated = await res.json();
    if (row) boRowReview(row)[field] = (updated.review && updated.review[field]) || '';
  } catch (err) {
    input.value = previous;
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan waktu aktual: ' + err.message);
  }
}

function borBargeBodyHtml() {
  if (!BOR_STATE.barges.length) return `<div class="bor-empty-row">No barge trips added yet.</div>`;
  return BOR_STATE.barges.map(borBargeRowHtml).join('');
}

function borBargeCardHtml() {
  const canEdit = borCanEdit();
  return `
    <div class="bor-card">
      <div class="bor-table-head-row">
        <div><span class="bor-panel-title">Barge Schedule</span><span class="bor-count-chip" id="borBargeCount">${BOR_STATE.barges.length} trips</span></div>
        ${canEdit ? `<button type="button" class="bor-btn bor-btn-solid" onclick="borAddBarge()">+ Add</button>` : ''}
      </div>
      <div class="bor-table-scroll">
        <div class="bor-barge-grid" id="borBargeGrid">
          ${borBargeHeaderHtml()}
          ${borBargeBodyHtml()}
        </div>
      </div>
    </div>
  `;
}

function borRefreshBargeTable() {
  const grid = document.getElementById('borBargeGrid');
  if (grid) grid.innerHTML = borBargeHeaderHtml() + borBargeBodyHtml();
  const count = document.getElementById('borBargeCount');
  if (count) count.textContent = `${BOR_STATE.barges.length} trips`;
  borSyncRowSnapshot();
  borRefreshFooter();
}

// Form 3D now lives entirely on this Review page (moved out of the Order Tunggal /
// Tambah form): a Shipper without Form 3D yet can still reach Review (Next Step no
// longer requires it) and attach it here, while still EDITING. Submit Request still
// requires >=1 row — backend validateBookingOrderPayload's REQUESTED-only check is
// unchanged, so the gate just moved checkpoints instead of disappearing.
function borForm3dRowHtml(row, i) {
  return `
    <div class="bof-table-row">
      <div class="bof-prefixed-input"><input type="text" value="${pcEscapeHtml(row.value || '')}" oninput="borUpdateForm3dValue(${i}, this.value)"></div>
      <div class="bof-file-cell">
        ${row.fileName ? `
          <span class="bof-file-name"><span class="bof-file-badge">${pcEscapeHtml((row.fileName.split('.').pop() || '').toUpperCase())}</span>${pcEscapeHtml(row.fileName)}</span>
        ` : `<label class="bof-dropzone">Drop file or browse<input type="file" onchange="borForm3dFileChange(${i}, this)"></label>`}
        <div class="bof-file-actions">
          ${row.fileName ? `<button type="button" class="doc-btn doc-btn-preview" title="Pratinjau" onclick="borPreviewForm3dFile(${i})">${BO_PREVIEW_ICON}</button>` : ''}
          ${row.fileName ? `<button type="button" class="doc-btn doc-btn-download" title="Unduh" onclick="borDownloadForm3dFile(${i})">⬇</button>` : ''}
          <button type="button" class="doc-btn doc-btn-delete" title="Hapus" onclick="borRemoveForm3d(${i})"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
        </div>
      </div>
      <div class="bof-valid-cell"><span class="status-pill ${row.valid === 'Valid' ? 'status-done' : 'status-pending'}">${pcEscapeHtml(row.valid || 'Pending')}</span></div>
    </div>
  `;
}

// Read-only rendering (Master, or Shipper once status has left EDITING) — a plain
// .bor-doc-row per Form3D so Download keeps working under both disable-passes
// (renderBookingOrderReview's and boMasterView's) without needing new exemption classes.
function borForm3dReadRowHtml(row, i) {
  const v = row.valid || 'Pending';
  return `
    <div class="bor-doc-row">
      <div>
        <div class="bor-label">Form 3D Number</div>
        <div class="bor-value bor-mono" style="margin-top:7px;">${pcEscapeHtml(row.value || '')} <span class="status-pill ${v === 'Valid' ? 'status-done' : 'status-pending'}">${pcEscapeHtml(v)}</span></div>
      </div>
      <div class="bor-doc-actions">
        <button type="button" class="bor-btn bor-btn-outline" onclick="borPreviewForm3dFile(${i})">Preview</button>
        <button type="button" class="bor-btn bor-btn-outline" onclick="borDownloadForm3dReadFile(${i})">&darr; Download</button>
      </div>
    </div>
  `;
}

function borForm3dCardHtml() {
  const canEdit = borCanEdit();
  const rows = BOR_STATE.form3Ds;
  if (canEdit) {
    return `
      <div class="bor-card" id="borForm3dCard">
        <div class="bor-table-head-row">
          <div><span class="bor-panel-title">Form 3D</span><span class="bor-count-chip">${rows.length} dokumen</span></div>
          <button type="button" class="bor-btn bor-btn-solid" onclick="borAddForm3d()">+ Add</button>
        </div>
        ${rows.length ? `
        <div class="bof-table has-valid">
          <div class="bof-table-head">
            <span>Form 3D Number</span>
            <span>Form 3D File</span>
            <span style="text-align:center;">Valid</span>
          </div>
          ${rows.map(borForm3dRowHtml).join('')}
        </div>` : `<div class="bor-empty-row">Belum ada Form 3D. Klik + Add untuk menambahkan.</div>`}
      </div>
    `;
  }
  return `
    <div class="bor-card" id="borForm3dCard">
      <div class="bor-panel-title-row"><div class="bor-panel-title">Form 3D</div></div>
      ${rows.length ? rows.map(borForm3dReadRowHtml).join('') : `<div class="bor-empty-row">Belum ada Form 3D.</div>`}
    </div>
  `;
}

function borRefreshForm3dCard() {
  const card = document.getElementById('borForm3dCard');
  if (card) card.outerHTML = borForm3dCardHtml();
  borSyncRowSnapshot();
}

function borAddForm3d() {
  BOR_STATE.form3Ds.push({ id: BOF_ID_SEQ++, value: '', file: null, fileName: '', storedFilename: null, valid: 'Pending' });
  borRefreshForm3dCard();
}

function borUpdateForm3dValue(i, value) {
  const row = BOR_STATE.form3Ds[i];
  if (row) row.value = value;
  borUpdateDirtyUi();
}

function borForm3dFileChange(i, inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  const row = BOR_STATE.form3Ds[i];
  if (row) {
    row.file = file;
    row.fileName = file.name;
    borRefreshForm3dCard();
  }
}

function borPreviewForm3dFile(i) {
  const row = BOR_STATE.form3Ds[i];
  if (!row || (!row.file && !row.storedFilename)) {
    alert('Belum ada file Form 3D yang diunggah.');
    return;
  }
  boOpenFilePreview({ file: row.file, storedFilename: row.storedFilename, fileName: row.fileName, title: 'Form 3D' });
}

function borDownloadForm3dFile(i) {
  const row = BOR_STATE.form3Ds[i];
  if (!row) return;
  if (row.file) {
    const url = URL.createObjectURL(row.file);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  if (row.storedFilename) window.open(boFileUrl(row.storedFilename, row.fileName), '_blank');
}

function borDownloadForm3dReadFile(i) {
  const row = BOR_STATE.form3Ds[i];
  if (row && row.storedFilename) {
    window.open(boFileUrl(row.storedFilename, row.fileName), '_blank');
  } else {
    alert('Belum ada file Form 3D yang diunggah.');
  }
}

function borRemoveForm3d(i) {
  BOR_STATE.form3Ds.splice(i, 1);
  borRefreshForm3dCard();
}

function borDownloadBargeFile(i, kind) {
  const b = BOR_STATE.barges[i];
  if (!b) return;
  const file = b[`${kind}File`];
  if (file) {
    const url = URL.createObjectURL(file);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  const storedFilename = b[`${kind}StoredFilename`];
  const fileName = b[`${kind}FileName`];
  if (storedFilename) {
    window.open(boFileUrl(storedFilename, fileName), '_blank');
  } else {
    alert('File tidak tersedia.');
  }
}

const BOR_JETTIES = ['PT Mitra Terminal Kaltim Dermaga 2', 'Loa Kulu Coal Terminal', 'LOA GAGAK COAL TERMINAL', 'GUNUNG BARA UTAMA'];

// Shown exactly as typed — users enter the "TB." / "BG." prefix themselves.
function borTugLabel(tug) { return tug || ''; }
function borBargeLabel(barge) { return barge || ''; }

// ETA to MV must always be after ETD from Jetty — lock the picker to dates/times on or after it.
function borOpenEtaPicker(inputEl) {
  const etdVal = document.getElementById('borModalDate').value;
  const minDate = pcParseDateTime(etdVal);
  pcOpenDatePicker(inputEl, { withTime: true, minDate });
}

// Actual Time to MV -> Commence Discharge -> Complete Discharge run in that order, so each
// picker is locked to on/after the previous step's value (when it has one).
function borOpenActualPicker(inputEl, prevId) {
  const prev = prevId ? document.getElementById(prevId).value : '';
  const minDate = prev ? pcParseDateTime(prev) : null;
  pcOpenDatePicker(inputEl, minDate ? { withTime: true, minDate } : { withTime: true });
}

// Returns an error message if the three actual-time fields are out of order, else ''.
function borActualTimesError(actualEta, commence, complete) {
  const t = v => { const d = v ? pcParseDateTime(v) : null; return d ? d.getTime() : null; };
  const a = t(actualEta), c = t(commence), f = t(complete);
  if (c !== null && a !== null && c < a) return 'Commence Discharge tidak boleh sebelum Actual Time to MV.';
  if (f !== null && c !== null && f < c) return 'Complete Discharge tidak boleh sebelum Commence Discharge.';
  if (f !== null && c === null && a !== null && f < a) return 'Complete Discharge tidak boleh sebelum Actual Time to MV.';
  return '';
}

// Estimate Departure must be after Estimate Arrival — same lock pattern as ETA to MV above.
function bofOpenEtdPicker(inputEl) {
  const etaVal = document.getElementById('bofEta').value;
  const minDate = pcParseDateTime(etaVal);
  pcOpenDatePicker(inputEl, { minDate });
}

// Lay Can To must be after Lay Can From.
function bofOpenLayCanToPicker(inputEl) {
  const fromVal = document.getElementById('bofLayCanFrom').value;
  const minDate = pcParseDateTime(fromVal);
  pcOpenDatePicker(inputEl, { minDate });
}

function borBargeModalHtml(editIndex) {
  const b = (editIndex !== null && editIndex !== undefined) ? BOR_STATE.barges[editIndex] : null;
  // Post-submit (docs/adr/0007...): the trip's schedule is frozen once EDITING is over,
  // but Cargo Aktual and LHV/Draft Survey stay open — loading is still in progress.
  const locked = !!b && !(borCanEdit());
  const lockedAttr = locked ? 'disabled' : '';
  return `
    <div class="modal-overlay" id="borBargeModalOverlay" onclick="if(event.target===this) borCloseBargeModal()">
      <div class="modal-card pc-modal-card bor-barge-modal-card">
        <div class="doc-preview-head">
          <h2>Barge Schedule</h2>
          <button class="doc-preview-close" onclick="borCloseBargeModal()" title="Tutup">&times;</button>
        </div>
        <div class="pc-modal-body">
          <div class="ci-grid ci-grid-3col pc-modal-grid" style="flex-shrink:0;">
            <div class="ci-field">
              <label>Tugboat Name</label>
              <input type="text" id="borModalTug" value="${b ? pcEscapeHtml(b.tug) : ''}" ${lockedAttr}>
            </div>
            <div class="ci-field">
              <label>Barge Name</label>
              <input type="text" id="borModalBarge" value="${b ? pcEscapeHtml(b.barge) : ''}" ${lockedAttr}>
            </div>
            <div class="ci-field">
              <label>Loading Jetty</label>
              <select id="borModalDep" ${lockedAttr}>
                <option value="">Pilih Jetty</option>
                ${BOR_JETTIES.map(j => `<option value="${pcEscapeHtml(j)}"${b && b.dep === j ? ' selected' : ''}>${pcEscapeHtml(j)}</option>`).join('')}
              </select>
            </div>
            <div class="ci-field">
              <label>ETD from Jetty</label>
              <input type="text" id="borModalDate" readonly placeholder="dd-MM-yyyy HH:mm:ss" value="${b ? pcEscapeHtml(b.date) : ''}" ${locked ? '' : `onclick="pcOpenDatePicker(this, {withTime: true})"`} ${lockedAttr}>
            </div>
            <div class="ci-field">
              <label>ETA to MV</label>
              <input type="text" id="borModalEta" readonly placeholder="dd-MM-yyyy HH:mm:ss" value="${b ? pcEscapeHtml(b.eta) : ''}" ${locked ? '' : `onclick="borOpenEtaPicker(this)"`} ${lockedAttr}>
            </div>
            <div class="ci-field">
              <label>Actual Time to MV</label>
              <input type="text" id="borModalActualEta" readonly placeholder="dd-MM-yyyy HH:mm:ss" value="${b ? pcEscapeHtml(b.actualEta || '') : ''}" onclick="borOpenActualPicker(this, null)">
            </div>
            <div class="ci-field">
              <label>Commence Discharge</label>
              <input type="text" id="borModalCommence" readonly placeholder="dd-MM-yyyy HH:mm:ss" value="${b ? pcEscapeHtml(b.commenceDischarge || '') : ''}" onclick="borOpenActualPicker(this, 'borModalActualEta')">
            </div>
            <div class="ci-field">
              <label>Complete Discharge</label>
              <input type="text" id="borModalComplete" readonly placeholder="dd-MM-yyyy HH:mm:ss" value="${b ? pcEscapeHtml(b.completeDischarge || '') : ''}" onclick="borOpenActualPicker(this, 'borModalCommence')">
            </div>
            <div class="ci-field">
              <label>Cargo Aktual</label>
              <div style="position:relative;">
                ${bofNumberInputHtml('borModalAktual', (b && b.aktual) ? b.aktual : '', 'padding-right:44px;')}
                <span style="position:absolute;right:1px;top:1px;bottom:1px;background:#eef1f4;border-left:1px solid #cdd3d9;border-radius:0 4px 4px 0;display:flex;align-items:center;padding:0 12px;font-size:13px;color:#555;">MT</span>
              </div>
            </div>
          </div>
          <div class="ci-grid pc-modal-grid bor-docfiles-row" style="padding-top:0;flex-shrink:0;">
            ${borBargeFileFieldHtml('lhv', 'LHV File', b)}
            ${borBargeFileFieldHtml('coa', 'Draft Survey File', b)}
            ${borBargeFileFieldHtml('sk', 'SK File', b)}
            ${borBargeFileFieldHtml('skab', 'SKAB File', b)}
          </div>
          <div class="pc-modal-grid bor-docfiles-row" id="borPreviewRow" style="padding-top:0;display:none;gap:40px;flex:1;min-height:0;">
            <div class="pc-modal-preview" id="borLhvPreviewWrap" style="flex:1;min-height:0;">
              <label>Pratinjau LHV</label>
              <div class="pc-modal-preview-placeholder">No file</div>
              <iframe id="borLhvPreview"></iframe>
            </div>
            <div class="pc-modal-preview" id="borCoaPreviewWrap" style="flex:1;min-height:0;">
              <label>Pratinjau Draft Survey</label>
              <div class="pc-modal-preview-placeholder">No file</div>
              <iframe id="borCoaPreview"></iframe>
            </div>
            <div class="pc-modal-preview" id="borSkPreviewWrap" style="flex:1;min-height:0;">
              <label>Pratinjau SK</label>
              <div class="pc-modal-preview-placeholder">No file</div>
              <iframe id="borSkPreview"></iframe>
            </div>
            <div class="pc-modal-preview" id="borSkabPreviewWrap" style="flex:1;min-height:0;">
              <label>Pratinjau SKAB</label>
              <div class="pc-modal-preview-placeholder">No file</div>
              <iframe id="borSkabPreview"></iframe>
            </div>
          </div>
        </div>
        <div class="ci-actions">
          <button class="btn btn-outline" onclick="borCloseBargeModal()">Close</button>
          <button class="btn btn-simpan" onclick="borSaveBargeModal(${editIndex === null || editIndex === undefined ? 'null' : editIndex})">Save</button>
        </div>
      </div>
    </div>
  `;
}

// Barge Schedule document kinds: LHV/Draft Survey/SK/SKAB all follow the same
// <kind>File / <kind>StoredFilename / <kind>FileName naming, so one generic set
// of helpers below covers all four instead of a per-kind ternary each.
const BOR_DOC_KINDS = ['lhv', 'coa', 'sk', 'skab'];
function borCapKind(kind) { return kind.charAt(0).toUpperCase() + kind.slice(1); }

const borPreviewUrls = { lhv: null, coa: null, sk: null, skab: null };

function borShowBargePreview(kind, file) {
  const cap = borCapKind(kind);
  const wrap = document.getElementById(`bor${cap}PreviewWrap`);
  const frame = document.getElementById(`bor${cap}Preview`);
  if (!wrap || !frame) return;
  const url = URL.createObjectURL(file);
  if (borPreviewUrls[kind]) URL.revokeObjectURL(borPreviewUrls[kind]);
  borPreviewUrls[kind] = url;
  frame.src = `${url}#view=FitH`;
  wrap.classList.add('pc-modal-preview-visible');
  document.getElementById('borBargeModalOverlay')?.classList.add('bor-has-preview');
  document.getElementById('borPreviewRow').style.display = 'flex';
}

function borBargeFileFieldHtml(kind, label, b) {
  const cap = borCapKind(kind);
  const fileName = b && b[`${kind}FileName`];
  return `
    <div class="ci-field">
      <label>${label}</label>
      <div class="bor-file-box">
        <label class="bor-file-btn" for="borModal${cap}">Choose File</label>
        <span class="bor-file-name" id="borModal${cap}Name">${fileName ? pcEscapeHtml(fileName) : 'No file chosen'}</span>
      </div>
      <input type="file" id="borModal${cap}" accept="application/pdf" class="bor-file-hidden-input" onchange="borBargeFileChange('${kind}')">
    </div>
  `;
}

function borBargeFileChange(kind) {
  const cap = borCapKind(kind);
  const file = document.getElementById(`borModal${cap}`).files[0];
  const nameEl = document.getElementById(`borModal${cap}Name`);
  if (nameEl) nameEl.textContent = file ? file.name : 'No file chosen';
  if (file && file.type === 'application/pdf') {
    borShowBargePreview(kind, file);
    return;
  }
  const wrap = document.getElementById(`bor${cap}PreviewWrap`);
  const frame = document.getElementById(`bor${cap}Preview`);
  frame.src = '';
  wrap.classList.remove('pc-modal-preview-visible');
  const stillHasPreview = BOR_DOC_KINDS.some(k => document.getElementById(`bor${borCapKind(k)}PreviewWrap`)?.classList.contains('pc-modal-preview-visible'));
  document.getElementById('borBargeModalOverlay')?.classList.toggle('bor-has-preview', stillHasPreview);
  document.getElementById('borPreviewRow').style.display = stillHasPreview ? 'flex' : 'none';
}

function borOpenBargeModal(editIndex) {
  document.body.insertAdjacentHTML('beforeend', borBargeModalHtml(editIndex));
  const existing = (editIndex !== null && editIndex !== undefined) ? BOR_STATE.barges[editIndex] : null;
  if (existing) {
    BOR_DOC_KINDS.forEach(kind => {
      const file = existing[`${kind}File`];
      if (file && file.type === 'application/pdf') borShowBargePreview(kind, file);
    });
  }
}

function borCloseBargeModal() {
  document.getElementById('borBargeModalOverlay')?.remove();
  BOR_DOC_KINDS.forEach(kind => {
    if (borPreviewUrls[kind]) { URL.revokeObjectURL(borPreviewUrls[kind]); borPreviewUrls[kind] = null; }
  });
}

// Post-submit (locked schedule, docs/adr/0007...): Cargo Aktual + LHV/Draft Survey
// write straight through to the server via PUT /barges/:index, since there's no
// footer Save button in this state to defer them to (borFooterHtml only renders
// Save/Submit while EDITING).
async function borSaveBargeRestricted(editIndex) {
  const aktual = bofUnformatNumber(document.getElementById('borModalAktual').value);
  const lhvFile = document.getElementById('borModalLhv').files[0] || null;
  const coaFile = document.getElementById('borModalCoa').files[0] || null;
  const skFile = document.getElementById('borModalSk').files[0] || null;
  const skabFile = document.getElementById('borModalSkab').files[0] || null;
  const actualEta = document.getElementById('borModalActualEta').value.trim();
  const commenceDischarge = document.getElementById('borModalCommence').value.trim();
  const completeDischarge = document.getElementById('borModalComplete').value.trim();
  const timeErr = borActualTimesError(actualEta, commenceDischarge, completeDischarge);
  if (timeErr) { alert(timeErr); return; }
  const btn = document.querySelector('#borBargeModalOverlay .btn-simpan');
  if (btn) btn.disabled = true;
  try {
    const bookNumber = BOR_STATE.bookNumber;
    const payload = { aktual: Number(aktual) || 0, actualEta, commenceDischarge, completeDischarge };
    if (lhvFile) {
      const r = await boUploadFile(bookNumber, lhvFile);
      payload.lhvStoredFilename = r.storedFilename;
      payload.lhvFileName = r.originalFilename;
    }
    if (coaFile) {
      const r = await boUploadFile(bookNumber, coaFile);
      payload.coaStoredFilename = r.storedFilename;
      payload.coaFileName = r.originalFilename;
    }
    if (skFile) {
      const r = await boUploadFile(bookNumber, skFile);
      payload.skStoredFilename = r.storedFilename;
      payload.skFileName = r.originalFilename;
    }
    if (skabFile) {
      const r = await boUploadFile(bookNumber, skabFile);
      payload.skabStoredFilename = r.storedFilename;
      payload.skabFileName = r.originalFilename;
    }
    const res = await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/barges/${editIndex}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const savedRow = await res.json();
    const row = boFindRow(bookNumber);
    if (row) Object.assign(row, savedRow);
    BOR_STATE.barges = (savedRow.review.barges || []).map(b => ({ ...b }));
    borCloseBargeModal();
    borRefreshBargeTable();
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan: ' + err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function borSaveBargeModal(editIndex) {
  const existing = (editIndex !== null && editIndex !== undefined) ? BOR_STATE.barges[editIndex] : null;
  const locked = !!existing && !(borCanEdit());
  if (locked) {
    borSaveBargeRestricted(editIndex);
    return;
  }
  const tug = document.getElementById('borModalTug').value.trim();
  const barge = document.getElementById('borModalBarge').value.trim();
  const aktual = bofUnformatNumber(document.getElementById('borModalAktual').value);
  const dep = document.getElementById('borModalDep').value;
  const date = document.getElementById('borModalDate').value.trim();
  const eta = document.getElementById('borModalEta').value.trim();
  const actualEta = document.getElementById('borModalActualEta').value.trim();
  const commenceDischarge = document.getElementById('borModalCommence').value.trim();
  const completeDischarge = document.getElementById('borModalComplete').value.trim();
  const lhvFile = document.getElementById('borModalLhv').files[0] || null;
  const coaFile = document.getElementById('borModalCoa').files[0] || null;
  const skFile = document.getElementById('borModalSk').files[0] || null;
  const skabFile = document.getElementById('borModalSkab').files[0] || null;
  if (!tug || !barge || !date || !eta) {
    alert('Lengkapi Tugboat Name, Barge Name, Departure Time, dan ETA terlebih dahulu.');
    return;
  }
  const etdDt = pcParseDateTime(date);
  const etaDt = pcParseDateTime(eta);
  if (etdDt && etaDt && etaDt.getTime() < etdDt.getTime()) {
    alert('ETA to MV tidak boleh sebelum ETD from Jetty.');
    return;
  }
  const timeErr = borActualTimesError(actualEta, commenceDischarge, completeDischarge);
  if (timeErr) {
    alert(timeErr);
    return;
  }
  const entry = {
    tug, barge, dep, date, eta, actualEta, commenceDischarge, completeDischarge,
    aktual: Number(aktual) || 0,
    lhv: !!(lhvFile || (existing && existing.lhv)),
    coa: !!(coaFile || (existing && existing.coa)),
    sk: !!(skFile || (existing && existing.sk)),
    skab: !!(skabFile || (existing && existing.skab)),
    lhvFile: lhvFile || (existing ? existing.lhvFile : null),
    coaFile: coaFile || (existing ? existing.coaFile : null),
    skFile: skFile || (existing ? existing.skFile : null),
    skabFile: skabFile || (existing ? existing.skabFile : null),
    lhvFileName: lhvFile ? lhvFile.name : (existing ? existing.lhvFileName : ''),
    coaFileName: coaFile ? coaFile.name : (existing ? existing.coaFileName : ''),
    skFileName: skFile ? skFile.name : (existing ? existing.skFileName : ''),
    skabFileName: skabFile ? skabFile.name : (existing ? existing.skabFileName : ''),
  };
  if (existing) {
    Object.assign(existing, entry);
  } else {
    BOR_STATE.barges.push(entry);
  }
  borCloseBargeModal();
  borRefreshBargeTable();
}

function borAddBarge() {
  borOpenBargeModal(null);
}

function borEditBarge(i) {
  borOpenBargeModal(i);
}

async function borRemoveBarge(i) {
  if (!(await confirm('Hapus jadwal barge ini?'))) return;
  BOR_STATE.barges.splice(i, 1);
  borRefreshBargeTable();
}

function borFooterHtml(d) {
  const aktualSum = BOR_STATE.barges.reduce((s, b) => s + (Number(b.aktual) || 0), 0);
  const primary = borPrimaryAction(BOR_STATE.status);
  const canEdit = borCanEdit();
  const dirty = borIsDirty();
  const saveDisabled = BOR_STATE.status === 'APPROVED' && !dirty;
  const submitDisabled = BOR_STATE.status === 'APPROVED' && !borForm3dDirty();
  // Back to the Order Tunggal Edit form — same statuses boEditForm is offered for on
  // the Shipping Order list. bor-allow-post-submit keeps it clickable on a locked
  // page, since the Edit form is another way to reopen a REJECTED order.
  const canBack = !MASTER_VIEW_CUSTOMER_ID && ['EDITING', 'REJECTED', 'REQUESTED', 'APPROVED'].includes(BOR_STATE.status);
  const backHtml = canBack ? `<button type="button" class="btn btn-outline bor-allow-post-submit" onclick="borBackToEditForm()">&larr; Back</button>` : '';
  const actionsHtml = canEdit ? `
      <div class="bor-footer-actions">
        ${backHtml}
        <button type="button" class="btn btn-outline" id="borRevertBtn" onclick="borRevertChanges()" ${dirty ? '' : 'disabled'}>Revert Changes</button>
        <button type="button" class="btn btn-outline" id="borSaveBtn" onclick="borSaveOrder()" ${saveDisabled ? 'disabled' : ''}>Save</button>
        <button type="button" class="bor-btn bor-btn-solid" id="borSubmitBtn" onclick="borSubmitOrder('${primary.target}')" ${submitDisabled ? 'disabled' : ''}>${primary.label}</button>
      </div>` : (canBack ? `<div class="bor-footer-actions">${backHtml}</div>` : '');
  return `
    <div class="bor-footer" id="borFooter">
      <div class="bor-footer-left">
        <div class="bor-footer-stat">
          <span class="bor-footer-label">Total Cargo Aktual</span>
          <span class="bor-footer-value">${borThousands(aktualSum)} MT</span>
        </div>
      </div>
      ${actionsHtml}
    </div>
  `;
}

function borRefreshFooter() {
  const footer = document.getElementById('borFooter');
  if (footer && BOR_STATE.data) footer.outerHTML = borFooterHtml(BOR_STATE.data);
}

function borSerializeBarges(barges) {
  return barges.map(b => ({
    tug: b.tug, barge: b.barge, dep: b.dep, date: b.date, eta: b.eta, aktual: b.aktual,
    actualEta: b.actualEta || '', commenceDischarge: b.commenceDischarge || '', completeDischarge: b.completeDischarge || '',
    lhv: !!(b.lhvFile || b.lhvStoredFilename || b.lhv),
    coa: !!(b.coaFile || b.coaStoredFilename || b.coa),
    sk: !!(b.skFile || b.skStoredFilename || b.sk),
    skab: !!(b.skabFile || b.skabStoredFilename || b.skab),
    lhvFileName: b.lhvFileName || '',
    coaFileName: b.coaFileName || '',
    skFileName: b.skFileName || '',
    skabFileName: b.skabFileName || '',
    lhvStoredFilename: b.lhvStoredFilename || null,
    coaStoredFilename: b.coaStoredFilename || null,
    skStoredFilename: b.skStoredFilename || null,
    skabStoredFilename: b.skabStoredFilename || null,
  }));
}

async function borUploadPendingBargeFiles(bookNumber) {
  for (const b of BOR_STATE.barges) {
    if (b.lhvFile && !b.lhvStoredFilename) {
      const r = await boUploadFile(bookNumber, b.lhvFile);
      b.lhvStoredFilename = r.storedFilename;
      b.lhvFileName = r.originalFilename;
    }
    if (b.coaFile && !b.coaStoredFilename) {
      const r = await boUploadFile(bookNumber, b.coaFile);
      b.coaStoredFilename = r.storedFilename;
      b.coaFileName = r.originalFilename;
    }
    if (b.skFile && !b.skStoredFilename) {
      const r = await boUploadFile(bookNumber, b.skFile);
      b.skStoredFilename = r.storedFilename;
      b.skFileName = r.originalFilename;
    }
    if (b.skabFile && !b.skabStoredFilename) {
      const r = await boUploadFile(bookNumber, b.skabFile);
      b.skabStoredFilename = r.storedFilename;
      b.skabFileName = r.originalFilename;
    }
  }
}

async function borPersistOrder(statusOverride) {
  const bookNumber = BOR_STATE.data.bookNumber;
  const row = boFindRow(bookNumber);
  const review = row ? boRowReview(row) : { shippingInstructions: [], form3Ds: [], vesselType: '' };
  await borUploadPendingBargeFiles(bookNumber);
  await bofUploadPendingRows(bookNumber, BOR_STATE.form3Ds);
  const payload = {
    bookNumber,
    // Plain Save (no override) drops back to EDITING — even reopening a REQUESTED
    // order, so any edit forces a fresh Submit Request instead of silently
    // re-approving stale data (docs/adr/0007...). Exception: an APPROVED order whose
    // Form 3D is untouched stays APPROVED (Barge Schedule / Partner / Surveyor edits).
    status: statusOverride || (BOR_STATE.status === 'APPROVED' && !borForm3dDirty() ? 'APPROVED' : 'EDITING'),
    shippingType: BOR_STATE.data.shippingType,
    vessel: BOR_STATE.data.vessel,
    vesselType: review.vesselType || '',
    pbm: row ? row.pbm : '-',
    eta: BOR_STATE.data.eta,
    cargoLoadingPlan: BOR_STATE.data.cargoLoadingPlan,
    finalCargo: row ? row.finalCargo : '0.000',
    completedLoading: row ? row.completedLoading : '',
    joinCargo: row ? row.joinCargo : false,
    joinCargoCode: row ? row.joinCargoCode : '',
    detail: BOR_STATE.data,
    review: {
      // Spread first: preserves chatMessages/form3DDecidedBy/form3DDecidedAt already
      // on the row (docs/adr/0006...) — this payload only means to touch the fields
      // named explicitly below.
      ...review,
      partner: { ...BOR_STATE.partner },
      surveyorPic: { ...BOR_STATE.surveyorPic },
      barges: borSerializeBarges(BOR_STATE.barges),
      shippingInstructions: review.shippingInstructions || [],
      form3Ds: boSerializeRows(BOR_STATE.form3Ds),
      vesselType: review.vesselType || '',
    },
  };
  const res = await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
  const savedRow = await res.json();
  if (row) Object.assign(row, savedRow);
  else BO_DATA.unshift(savedRow);
  BOR_STATE.data = savedRow.detail;
  BOR_STATE.status = savedRow.status;
  BOR_STATE.partner = { ...savedRow.review.partner };
  BOR_STATE.surveyorPic = { ...savedRow.review.surveyorPic };
  BOR_STATE.barges = (savedRow.review.barges || []).map(b => ({ ...b }));
  BOR_STATE.form3Ds = (savedRow.review.form3Ds || []).map(f => ({ ...f }));
  return savedRow;
}

async function borSaveOrder() {
  try {
    await borPersistOrder();
    renderBookingSingleOrder(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan: ' + err.message);
  }
}

// targetStatus is always 'REQUESTED' (Submit Request) — see docs/adr/0007...
async function borSubmitOrder(targetStatus) {
  const bookNumber = BOR_STATE.data.bookNumber;
  try {
    await borPersistOrder(targetStatus);
    alertDismissible(`Booking Order ${bookNumber} berhasil diajukan.`, 'booking-order-submit');
    renderBookingSingleOrder(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengajukan: ' + err.message);
  }
}

// Booking Order status lifecycle (docs/adr/0007-collapse-form3d-multistage-status-to-single-approval.md):
// EDITING -> REQUESTED -> APPROVED|REJECTED (terminal). REJECTED resubmits via the Edit
// form (Save/Next Step reset status to EDITING), looping back to REQUESTED.
function borPrimaryAction(status) {
  return { label: 'Submit Request', target: 'REQUESTED' };
}

// Master's one write action (docs/adr/0007...) — only rendered for Master, only while
// a decision is actually pending. `.bor-master-action` is the escape hatch boMasterView's
// disable-everything pass (below) leaves alone.
function borMasterDecisionHtml() {
  if (!MASTER_VIEW_CUSTOMER_ID || BOR_STATE.status !== 'REQUESTED') return '';
  return `
    <div class="bor-card bor-master-action">
      <div class="bor-group-header">FORM 3D DECISION</div>
      <div class="bor-footer-actions" style="padding:16px;">
        <button type="button" class="bor-btn bor-btn-danger-outline" onclick="borReject()">Reject</button>
        <button type="button" class="bor-btn bor-btn-solid" onclick="borApprove()">Approve</button>
      </div>
    </div>
  `;
}

// Master's second order-level decision (docs/adr/0018): Approve sets Cleared Outbound,
// Reject (needs a Percakapan message) reopens the order at APPROVED.
function borPebDecisionHtml() {
  if (!MASTER_VIEW_CUSTOMER_ID || BOR_STATE.status !== 'PEB_SUBMITTED') return '';
  return `
    <div class="bor-card bor-master-action">
      <div class="bor-group-header">PEB DECISION</div>
      <div class="bor-footer-actions" style="padding:16px;">
        <button type="button" class="bor-btn bor-btn-danger-outline" onclick="borReject()">Reject</button>
        <button type="button" class="bor-btn bor-btn-solid" onclick="borApprove()">Approve</button>
      </div>
    </div>
  `;
}

function borFormatChatTime(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

// WhatsApp-style double check tick — grey (sent, other side hasn't opened the
// thread yet) or blue (other side opened it at/after this message's timestamp).
// There's no "single grey check" state here: a message only ever enters this
// list once the POST that created it has already succeeded (see borSendChat /
// masterChatSend), so "sent but not yet delivered" isn't a state this app can
// observe — every rendered message is already sent.
function borChatTickHtml(read) {
  return `<svg class="bor-chat-tick ${read ? 'bor-chat-tick-read' : ''}" viewBox="0 0 16 10" width="16" height="10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 5 L4 8 L9 2"/><path d="M6 5 L9 8 L14 2"/></svg>`;
}

// chatRead: { customer, master } ISO timestamps of when each side last opened
// this thread — used both for the sent-message read ticks (other side's
// timestamp) and for the WhatsApp-style "N pesan belum dibaca" divider, which
// sits above the first message the viewer hasn't seen since their own
// timestamp (undefined/null means "never opened", so everything from the
// other side counts as unread).
function borChatViewerRole() {
  return currentUser?.role === 'master' ? 'master' : 'customer';
}

function borChatUnreadIndices(messages, chatRead) {
  const viewerRole = borChatViewerRole();
  const myReadTime = chatRead?.[viewerRole] ? new Date(chatRead[viewerRole]).getTime() : NaN;
  const unreadIndices = [];
  messages.forEach((m, i) => {
    const isOwn = m.senderRole === viewerRole;
    if (!isOwn && (isNaN(myReadTime) || new Date(m.at).getTime() > myReadTime)) unreadIndices.push(i);
  });
  return unreadIndices;
}

function borChatMessagesHtml(messages, chatRead) {
  if (!messages.length) return `<div class="bor-chat-empty">Belum ada percakapan.</div>`;
  const viewerRole = borChatViewerRole();
  const otherRole = viewerRole === 'master' ? 'customer' : 'master';
  const otherReadTime = chatRead?.[otherRole] ? new Date(chatRead[otherRole]).getTime() : NaN;

  const unreadIndices = borChatUnreadIndices(messages, chatRead);
  const dividerIndex = unreadIndices[0];
  const dividerHtml = unreadIndices.length
    ? `<div class="bor-chat-unread-divider"><span>${unreadIndices.length} pesan belum dibaca</span></div>`
    : '';

  return messages.map((m, i) => {
    const isMaster = m.senderRole === 'master';
    const isOwn = (isMaster ? 'master' : 'customer') === viewerRole;
    const read = isOwn && !isNaN(otherReadTime) && new Date(m.at).getTime() <= otherReadTime;
    // A Master user wears two hats (anchorage operator vs Bea Cukai supervision —
    // there's no separate role, see CONTEXT.md/ADR-0008), so a master-sent message
    // carries which screen it was posted from. Untagged messages (pre-existing rows,
    // or anything posted outside the supervision screens) read as 'operator'.
    const tagHtml = isMaster
      ? `<span class="bor-chat-tag bor-chat-tag-${m.senderTag === 'pengawasan' ? 'pengawasan' : 'operator'}">${m.senderTag === 'pengawasan' ? 'Bea Cukai' : 'Operator'}</span>`
      : '';
    return `
    ${i === dividerIndex ? dividerHtml : ''}
    <div class="bor-chat-msg bor-chat-${isMaster ? 'master' : 'customer'} bor-chat-${isOwn ? 'own' : 'other'}">
      <div class="bor-chat-meta"><strong>${pcEscapeHtml(m.senderName)}</strong> ${tagHtml} <span class="bor-chat-time">${pcEscapeHtml(borFormatChatTime(m.at))}</span>${isOwn ? borChatTickHtml(read) : ''}</div>
      <div class="bor-chat-text">${pcEscapeHtml(m.text)}</div>
    </div>
  `;
  }).join('');
}

// --- Dokumen Pelengkap (Time Sheet, Dokumen PEB) — the shipper's
// loading-completion documents, researched by Bea Cukai Penelitian Tab 4/5 off
// form_3d's dokumen_*_stored columns (backend/routes/beaCukai.js, backend/routes/
// bookingOrder.js's /:bookNumber/dokap routes). Shipper-only. First shown once
// APPROVED — these are submitted during the loading process, after Form 3D/barge
// approval, not before. Once any file is uploaded the card stays visible (and
// replaceable) in every later status, e.g. after an edit resets the order to
// EDITING. Master already has read access via the Bea Cukai module. ---
const BOR_DOKAP_TYPES = [
  { key: 'time-sheet', field: 'timeSheet', label: 'Time Sheet' },
  { key: 'peb', field: 'peb', label: 'Dokumen PEB' },
];

// Master only reviews the Dokumen PEB (docs/adr/0018) — Time Sheet is read by Bea Cukai.
function borDokapTypes() {
  return MASTER_VIEW_CUSTOMER_ID ? BOR_DOKAP_TYPES.filter(t => t.key === 'peb') : BOR_DOKAP_TYPES;
}

// Why Submit Dokumen PEB is unavailable, or '' when it can be submitted. Mirrors the
// backend gate in POST /:bookNumber/peb/submit.
function borPebSubmitBlocker() {
  const row = boFindRow(BOR_STATE.bookNumber);
  const dokap = BOR_STATE.dokap || {};
  if (!dokap.timeSheet) return 'Unggah Time Sheet terlebih dahulu.';
  if (!dokap.peb) return 'Unggah Dokumen PEB terlebih dahulu.';
  if (!row || !row.selesaiMuatAt) return 'Menunggu pemuatan selesai (Selesai Muat).';
  return '';
}

function borDokapHtml() {
  // One independent card per document type, styled like the Form 3D card. Rendered
  // hidden unless APPROVED; borLoadDokap reveals them if any file exists.
  return borDokapTypes().map(t => `
    <div class="bor-card bor-allow-post-submit bor-dokap-card${MASTER_VIEW_CUSTOMER_ID ? ' bor-master-action' : ''}" id="borDokapCard-${t.key}"${BOR_STATE.status === 'APPROVED' ? '' : ' hidden'}>
      <div id="borDokapBody-${t.key}"><div class="placeholder-box">Memuat…</div></div>
    </div>
  `).join('');
}

function borDokapCardBodyHtml(t, f) {
  const locked = BO_PEB_LOCKED.includes(BOR_STATE.status);
  const canUpload = !MASTER_VIEW_CUSTOMER_ID && !locked;
  const isPeb = t.key === 'peb';
  const blocker = isPeb && canUpload && BOR_STATE.status === 'APPROVED' ? borPebSubmitBlocker() : '';
  const lockedChip = isPeb && locked
    ? `<span class="bor-count-chip">${BOR_STATE.status === 'CLEARED_OUTBOUND' ? 'Cleared Outbound' : 'Menunggu persetujuan Master'}</span>`
    : '';
  return `
    <div class="bor-table-head-row">
      <div><span class="bor-panel-title">${pcEscapeHtml(t.label)}</span><span class="bor-count-chip">${f ? 1 : 0} dokumen</span>${lockedChip}</div>
      <div class="bor-doc-actions">
        ${canUpload ? `
          <input type="file" id="borDokapFile-${t.key}" style="display:none" onchange="borUploadDokap('${t.key}')">
          <button type="button" class="bor-btn ${isPeb ? 'bor-btn-outline' : 'bor-btn-solid'}" onclick="document.getElementById('borDokapFile-${t.key}').click()">${f ? 'Ganti' : '+ Unggah'}</button>
        ` : ''}
        ${isPeb && canUpload && BOR_STATE.status === 'APPROVED' ? `<button type="button" class="bor-btn bor-btn-solid" ${blocker ? `disabled title="${pcEscapeHtml(blocker)}"` : ''} onclick="borSubmitPeb()">Submit Dokumen PEB</button>` : ''}
      </div>
    </div>
    ${f ? `
    <div class="bof-table has-status">
      <div class="bof-table-head">
        <span>${pcEscapeHtml(t.label)} File</span>
        <span style="text-align:center;">Status</span>
      </div>
      <div class="bof-table-row">
        <div class="bof-file-cell">
          <span class="bof-file-name"><span class="bof-file-badge">${pcEscapeHtml((f.original.split('.').pop() || '').toUpperCase())}</span>${pcEscapeHtml(f.original)}</span>
          <div class="bof-file-actions">
            <button type="button" class="doc-btn doc-btn-preview" title="Pratinjau" onclick="borPreviewDokap('${t.key}')">${BO_PREVIEW_ICON}</button>
            <a class="doc-btn doc-btn-download" title="Unduh" href="${boFileUrl(f.stored, f.original)}" target="_blank" rel="noopener">⬇</a>
          </div>
        </div>
        <div class="bof-valid-cell"><span class="status-pill status-done">Sudah diunggah</span></div>
      </div>
    </div>` : `<div class="bor-empty-row">Belum ada ${pcEscapeHtml(t.label)}.${canUpload ? ' Klik + Unggah untuk menambahkan.' : ''}</div>`}
    ${isPeb && canUpload && blocker ? `<div class="bor-empty-row" style="padding-top:0;">${pcEscapeHtml(blocker)}</div>` : ''}
  `;
}

async function borLoadDokap() {
  if (!document.querySelector('.bor-dokap-card')) return;
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(BOR_STATE.bookNumber)}/dokap`));
    if (!res.ok) throw new Error(`API ${res.status}`);
    BOR_STATE.dokap = await res.json();
    const hasUpload = borDokapTypes().some(t => BOR_STATE.dokap[t.field]);
    borDokapTypes().forEach(t => {
      const cardEl = document.getElementById(`borDokapCard-${t.key}`);
      if (cardEl) cardEl.hidden = BOR_STATE.status !== 'APPROVED' && !hasUpload;
      const bodyEl = document.getElementById(`borDokapBody-${t.key}`);
      if (bodyEl) bodyEl.innerHTML = borDokapCardBodyHtml(t, BOR_STATE.dokap[t.field]);
    });
  } catch (err) {
    if (err.message === 'unauthorized') return;
    borDokapTypes().forEach(t => {
      const bodyEl = document.getElementById(`borDokapBody-${t.key}`);
      if (bodyEl) bodyEl.innerHTML = `<div class="bo-empty-cell">Gagal memuat: ${err.message}</div>`;
    });
  }
}

function borPreviewDokap(typeKey) {
  const t = BOR_DOKAP_TYPES.find(x => x.key === typeKey);
  const f = t && BOR_STATE.dokap && BOR_STATE.dokap[t.field];
  if (f) boOpenFilePreview({ storedFilename: f.stored, fileName: f.original, title: t.label });
}

async function borUploadDokap(typeKey) {
  const input = document.getElementById(`borDokapFile-${typeKey}`);
  const file = input && input.files && input.files[0];
  if (!file) return;
  const formData = new FormData();
  formData.append('file', file);
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(BOR_STATE.bookNumber)}/dokap/${typeKey}`), {
      method: 'POST', body: formData,
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    await borLoadDokap();
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengunggah dokumen: ' + err.message);
  } finally {
    if (input) input.value = '';
  }
}

async function borSubmitPeb() {
  if (borPebSubmitBlocker()) return;
  if (!(await confirm('Ajukan Dokumen PEB? Seluruh data booking order akan dikunci sampai Master memutuskan.'))) return;
  const bookNumber = BOR_STATE.bookNumber;
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/peb/submit`), { method: 'POST' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const updated = await res.json();
    const row = boFindRow(bookNumber);
    if (row) Object.assign(row, updated);
    boEditReview(bookNumber);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengajukan Dokumen PEB: ' + err.message);
  }
}

// Percakapan (docs/adr/0007... + CONTEXT.md) — one thread per Booking Order, visible
// from first REQUESTED onward, open to Shipper and Master alike, never
// itself a status-changing action. Rendered as a floating bottom-right popup that
// starts collapsed (launcher icon + unread badge) and expands on click; the thread
// is only marked read when the popup is expanded, not on page open.
function borChatHtml() {
  if (BOR_STATE.status === 'EDITING') return '';
  const row = boFindRow(BOR_STATE.bookNumber);
  const messages = row ? (boRowReview(row).chatMessages || []) : [];
  return `
    <div class="bor-chat-popup bor-master-action" id="borChatPopup">
      <div class="bor-chat-panel" id="borChatPanel" role="dialog" aria-label="Percakapan" hidden>
        <div class="bor-chat-resize" onpointerdown="borChatResizeStart(event)" title="Tarik untuk ubah ukuran"></div>
        <div class="bor-chat-panel-header">
          <span>Percakapan · ${pcEscapeHtml(BOR_STATE.bookNumber || '')}</span>
          <button type="button" class="bor-chat-close" onclick="borChatClose()" aria-label="Minimize">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
        </div>
        <div class="bor-chat-list" id="borChatList">${borChatMessagesHtml(messages, row?.chatRead)}</div>
        <div class="bor-chat-input-row">
          <input type="text" id="borChatInput" placeholder="Tulis pesan..." onkeydown="if (event.key === 'Enter') borSendChat()">
          <button type="button" class="bor-btn bor-btn-solid" onclick="borSendChat()">Kirim</button>
        </div>
      </div>
      <button type="button" class="bor-chat-launcher" id="borChatLauncher" onclick="borChatToggle()" aria-label="Buka Percakapan">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span class="bor-chat-badge" id="borChatBadge" hidden></span>
      </button>
    </div>
  `;
}

function borChatRefreshBadge() {
  const badge = document.getElementById('borChatBadge');
  if (!badge) return;
  const row = boFindRow(BOR_STATE.bookNumber);
  const count = row ? borChatUnreadIndices(boRowReview(row).chatMessages || [], row.chatRead).length : 0;
  badge.textContent = count > 99 ? '99+' : String(count);
  badge.hidden = count === 0;
}

function borChatIsOpen() {
  const panel = document.getElementById('borChatPanel');
  return !!panel && !panel.hidden;
}

function borChatOpen() {
  const panel = document.getElementById('borChatPanel');
  if (!panel || !panel.hidden) return;
  panel.hidden = false;
  borChatApplySize(panel);
  document.getElementById('borChatPopup')?.classList.add('bor-chat-open');
  const listEl = document.getElementById('borChatList');
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
  const input = document.getElementById('borChatInput');
  if (input && !input.disabled) input.focus();
  borChatMarkRead(BOR_STATE.bookNumber);
}

function borChatClose() {
  const panel = document.getElementById('borChatPanel');
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  document.getElementById('borChatPopup')?.classList.remove('bor-chat-open');
}

// Drag-to-resize from the panel's top-left corner — the panel is anchored
// bottom-right, so that's the corner that moves. The chosen size is a per-viewer
// convenience kept in localStorage (best-effort; falls back to the CSS default).
const BOR_CHAT_SIZE_KEY = 'borChatSize';
const BOR_CHAT_MIN_W = 300;
const BOR_CHAT_MIN_H = 320;

function borChatClampSize(w, h) {
  const maxW = window.innerWidth - 48;
  const maxH = window.innerHeight - 120;
  return {
    w: Math.round(Math.max(BOR_CHAT_MIN_W, Math.min(w, maxW))),
    h: Math.round(Math.max(BOR_CHAT_MIN_H, Math.min(h, maxH))),
  };
}

function borChatApplySize(panel) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(BOR_CHAT_SIZE_KEY) || 'null'); } catch (err) { /* ignore */ }
  if (!saved || !saved.w || !saved.h) return;
  const { w, h } = borChatClampSize(saved.w, saved.h);
  panel.style.width = w + 'px';
  panel.style.height = h + 'px';
}

function borChatResizeStart(e) {
  const panel = document.getElementById('borChatPanel');
  if (!panel) return;
  e.preventDefault();
  const handle = e.currentTarget;
  handle.setPointerCapture(e.pointerId);
  const rect = panel.getBoundingClientRect();
  const startX = e.clientX, startY = e.clientY, startW = rect.width, startH = rect.height;
  panel.classList.add('bor-chat-resizing');
  const onMove = (ev) => {
    const { w, h } = borChatClampSize(startW + (startX - ev.clientX), startH + (startY - ev.clientY));
    panel.style.width = w + 'px';
    panel.style.height = h + 'px';
  };
  const onUp = () => {
    handle.removeEventListener('pointermove', onMove);
    handle.removeEventListener('pointerup', onUp);
    handle.removeEventListener('pointercancel', onUp);
    panel.classList.remove('bor-chat-resizing');
    try {
      localStorage.setItem(BOR_CHAT_SIZE_KEY, JSON.stringify({ w: panel.offsetWidth, h: panel.offsetHeight }));
    } catch (err) { /* ignore */ }
  };
  handle.addEventListener('pointermove', onMove);
  handle.addEventListener('pointerup', onUp);
  handle.addEventListener('pointercancel', onUp);
}

function borChatToggle() {
  if (borChatIsOpen()) borChatClose(); else borChatOpen();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && borChatIsOpen()) borChatClose();
});

async function borSendChat() {
  const input = document.getElementById('borChatInput');
  const text = (input ? input.value : '').trim();
  if (!text) return;
  const bookNumber = BOR_STATE.bookNumber;
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/chat`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const { chatMessages } = await res.json();
    const row = boFindRow(bookNumber);
    if (row) boRowReview(row).chatMessages = chatMessages;
    const listEl = document.getElementById('borChatList');
    if (listEl) { listEl.innerHTML = borChatMessagesHtml(chatMessages, row?.chatRead); listEl.scrollTop = listEl.scrollHeight; }
    if (input) input.value = '';
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengirim pesan: ' + err.message);
  }
}

async function borSendDecision(decision, message) {
  const bookNumber = BOR_STATE.bookNumber;
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/${BOR_STATE.status === 'PEB_SUBMITTED' ? 'peb-decision' : 'decision'}`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, message }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const updated = await res.json();
    const row = boFindRow(bookNumber);
    if (row) Object.assign(row, updated);
    if (typeof BOR_STATE.masterRefresh === 'function') BOR_STATE.masterRefresh();
    else boMasterView(bookNumber);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal memproses keputusan: ' + err.message);
  }
}

async function borApprove() {
  const isPeb = BOR_STATE.status === 'PEB_SUBMITTED';
  if (!(await confirm(isPeb
    ? 'Setujui Dokumen PEB ini? Booking order akan berstatus Cleared Outbound dan tidak dapat diubah lagi.'
    : 'Setujui booking order ini? Semua dokumen Form 3D akan ditandai Valid.'))) return;
  borSendDecision('APPROVED');
}

function borReject() {
  const input = document.getElementById('borChatInput');
  const message = (input ? input.value : '').trim();
  borSendDecision('REJECTED', message);
}

function renderBookingOrderReview(contentEl) {
  const d = BOR_STATE.data;
  borTakePristine();
  contentEl.innerHTML = `
    <div class="bor-page">
      ${borHeaderHtml(d)}
      ${borDetailGridHtml(d)}
      ${borForm3dCardHtml()}
      <div class="bor-two-col">
        ${borSurveyorCardHtml(d)}
        ${borPartnerCardHtml()}
      </div>
      ${borActualTimeCardHtml('actualArrivalAt', 'Vessel Actual Arrival')}
      ${borBargeCardHtml()}
      ${borMasterDecisionHtml()}
      ${borDokapHtml()}
      ${borActualTimeCardHtml('actualDepartureAt', 'Vessel Actual Departure')}
      ${borPebDecisionHtml()}
      ${borChatHtml()}
      ${borFooterHtml(d)}
    </div>
    <div id="borPrintArea" class="bor-print-only"></div>
  `;
  contentEl.scrollTop = 0;
  borChatRefreshBadge();
  borLoadDokap();
  // EDITING, REQUESTED, APPROVED and REJECTED orders can Save/Submit Request from
  // this page (see borCanEdit) — editing a REQUESTED/APPROVED/REJECTED order resets
  // it to EDITING on Save, requiring a fresh Submit Request (a REJECTED order can
  // also go through the Order Tunggal Edit form). CANCELED is locked here.
  // Shipper can still read/download and use Percakapan in every locked state.
  if (!MASTER_VIEW_CUSTOMER_ID && !borCanEdit()) {
    contentEl.querySelectorAll('button, input, textarea, select').forEach(el => {
      if (el.closest('.bor-doc-row') || el.closest('.bor-master-action') || el.closest('.bor-allow-post-submit') || el.classList.contains('bor-print-btn')) return;
      el.disabled = true;
    });
  }
}

// Expanding the Percakapan popup marks the other side's messages read — a
// Shipper via /chat/read, a Master via the Master Chat module's own read endpoint
// (same one masterChatMarkRead uses). Best-effort, a failure shouldn't block the page.
async function borChatMarkRead(bookNumber) {
  const viewerRole = borChatViewerRole();
  const url = viewerRole === 'master'
    ? `${MASTER_CHAT_API_BASE}/${encodeURIComponent(bookNumber)}/read`
    : `${BO_API_BASE}/${encodeURIComponent(bookNumber)}/chat/read`;
  try {
    const res = await apiFetch(scopedUrl(url), { method: 'POST' });
    if (!res.ok) return;
    const row = boFindRow(bookNumber);
    if (row) row.chatRead = { ...(row.chatRead || {}), [viewerRole]: new Date().toISOString() };
    if (BOR_STATE.bookNumber === bookNumber) borChatRefreshBadge();
  } catch (err) { /* best-effort */ }
}

async function bofLoadMasters() {
  try {
    const [vRes, lpRes] = await Promise.all([
      apiFetch(scopedUrl(`${BO_API_BASE}/vessels`)),
      apiFetch(scopedUrl(`${BO_API_BASE}/loading-points`)),
    ]);
    if (vRes.ok) {
      const vessels = await vRes.json();
      BOF_VESSELS.length = 0;
      Object.keys(BOF_VESSEL_GRT).forEach(k => delete BOF_VESSEL_GRT[k]);
      Object.keys(BOF_VESSEL_DATA).forEach(k => delete BOF_VESSEL_DATA[k]);
      vessels.forEach(v => {
        BOF_VESSELS.push(v.namaKapal);
        BOF_VESSEL_GRT[v.namaKapal] = v.grt || '';
        BOF_VESSEL_DATA[v.namaKapal] = v;
      });
    }
    if (lpRes.ok) {
      const points = await lpRes.json();
      BOF_LOADING_POINTS.length = 0;
      points.forEach(p => BOF_LOADING_POINTS.push(p));
    }
  } catch (err) {
    if (err.message !== 'unauthorized') console.error('Gagal memuat master data:', err.message);
  }
}

async function renderBookingOrderForm(contentEl, editRow, keepDraft) {
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Booking Order</h1>
      <div class="breadcrumb">Shipping Order / Reguler / Order Tunggal</div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  await bofLoadMasters();
  if (keepDraft) {
    // Returning from the Vessel Form: keep the state stashed by bofStashDraft().
  } else if (editRow) {
    const review = boRowReview(editRow);
    BOF_STATE.shippingInstructions = review.shippingInstructions.map(r => ({ ...r }));
    BOF_STATE.form3Ds = review.form3Ds.map(r => ({ ...r }));
    BOF_STATE.vesselType = review.vesselType || '';
    BOF_STATE.prefill = { ...boRowDetail(editRow) };
    BOF_STATE.editingBookNumber = editRow.bookNumber;
    const usedIds = [...BOF_STATE.shippingInstructions, ...BOF_STATE.form3Ds].map(r => r.id);
    BOF_ID_SEQ = usedIds.length ? Math.max(...usedIds) + 1 : 1;
  } else {
    BOF_STATE.shippingInstructions = [];
    BOF_STATE.form3Ds = [];
    BOF_STATE.vesselType = '';
    BOF_STATE.prefill = null;
    BOF_STATE.editingBookNumber = null;
    BOF_ID_SEQ = 1;
  }
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Booking Order</h1>
      <div class="breadcrumb"><a class="bof-link" onclick="renderBookingSingleOrder(document.getElementById('content'))">Shipping Order / Reguler / Order Tunggal</a> <span class="current">/ ${(editRow || (keepDraft && BOF_STATE.editingBookNumber)) ? 'Edit' : 'Tambah'}</span></div>
    </div>
    <div class="bo-section-title" style="font-size:16px;">Booking Order Form</div>
    ${bofVesselSectionHtml()}
    ${bofRouteScheduleSectionHtml()}
    ${bofCargoSectionHtml()}
    ${bofRowListHtml('si')}
    <div class="ci-actions">
      <button type="button" class="btn btn-outline" onclick="renderBookingSingleOrder(document.getElementById('content'))">Batal</button>
      <button type="button" class="btn btn-outline" onclick="bofSave()">Save</button>
      <button type="button" class="btn btn-next" onclick="bofNextStep()">Next Step</button>
    </div>
  `;
  contentEl.scrollTop = 0;
}

function boEditForm(bookNumber) {
  const row = boFindRow(bookNumber);
  if (!row) return;
  if (row.status === 'REQUESTED') {
    alertDismissible(`Booking Order ${row.bookNumber} sedang menunggu keputusan Master. Mengedit akan mengembalikannya ke draft dan harus diajukan ulang.`, 'booking-order-edit-requested');
  } else if (row.status === 'APPROVED') {
    alertDismissible(`Booking Order ${row.bookNumber} sudah disetujui. Menyimpan perubahan akan mengembalikannya ke draft dan harus diajukan ulang.`, 'booking-order-edit-approved');
  }
  renderBookingOrderForm(document.getElementById('content'), row);
}

function boEditReview(bookNumber) {
  const row = boFindRow(bookNumber);
  if (!row) return;
  const d = boRowDetail(row);
  const review = boRowReview(row);
  BOR_STATE.bookNumber = row.bookNumber;
  BOR_STATE.createdAt = d.createdAt;
  BOR_STATE.status = row.status;
  BOR_STATE.data = { ...d };
  BOR_STATE.partner = { ...review.partner };
  BOR_STATE.surveyorPic = { ...review.surveyorPic };
  BOR_STATE.barges = review.barges.map(b => ({ ...b }));
  BOR_STATE.form3Ds = review.form3Ds.map(f => ({ ...f }));
  renderBookingOrderReview(document.getElementById('content'));
}

const JC_MOCK_DATA = [
  {
    code: 'JC-202607-000027', vessel: 'MV. MICHALIS JR', vesselType: 'Gearless', shippingType: 'INTERNATIONAL',
    pbm: 'PT. SURJA KARJA MARUBHENI (SUKAMARU)', fc: 'PT Pelayaran Sinar Shipping Indonesia',
    stowagePlan: '74500.00 MT', totalJoined: '74500.00 MT', available: '0.00 MT', status: 'CLOSED', members: [],
  },
  {
    code: 'JC-202607-000026', vessel: 'MV. CL JUDY', vesselType: 'Geared', shippingType: 'INTERNATIONAL',
    pbm: 'PT MAESTRO LOGISTIC SAMBOJA', fc: '-',
    stowagePlan: '60500.00 MT', totalJoined: '60500.00 MT', available: '0.00 MT', status: 'CLOSED',
    members: [
      { bookNumber: 'BK-202607-000041', pbm: 'PT MAESTRO LOGISTIC SAMBOJA', cargo: '32000.00 MT' },
      { bookNumber: 'BK-202607-000042', pbm: 'PT MAESTRO LOGISTIC SAMBOJA', cargo: '28500.00 MT' },
    ],
  },
  {
    code: 'JC-202607-000025', vessel: 'KONSTANTINOS II', vesselType: 'Gearless', shippingType: 'INTERNATIONAL',
    pbm: 'PT. HANDIL BERKAH PERMATA', fc: 'WHS Maritime Investments',
    stowagePlan: '78430.00 MT', totalJoined: '78430.00 MT', available: '0.00 MT', status: 'CLOSED',
    members: [
      { bookNumber: 'BK-202607-000039', pbm: 'PT. HANDIL BERKAH PERMATA', cargo: '78430.00 MT' },
    ],
  },
  {
    code: 'JC-202606-000024', vessel: 'MV. AGONISTIS', vesselType: 'Geared', shippingType: 'INTERNATIONAL',
    pbm: 'KUTAI TRANS MARITIM', fc: '-',
    stowagePlan: '56665.00 MT', totalJoined: '56665.00 MT', available: '0.00 MT', status: 'CLOSED',
    members: [
      { bookNumber: 'BK-202606-000030', pbm: 'KUTAI TRANS MARITIM', cargo: '56665.00 MT' },
    ],
  },
  {
    code: 'JC-202606-000022', vessel: 'MV. ALFIOS', vesselType: 'Geared', shippingType: 'INTERNATIONAL',
    pbm: 'KUTAI TRANS MARITIM', fc: '-',
    stowagePlan: '56393.00 MT', totalJoined: '56393.00 MT', available: '0.00 MT', status: 'CLOSED',
    members: [
      { bookNumber: 'BK-202606-000028', pbm: 'KUTAI TRANS MARITIM', cargo: '56393.00 MT' },
    ],
  },
];

let jcPageSize = 10;
let jcCurrentPage = 1;

function jcStatusPill(status) {
  const map = { CLOSED: 'status-cancel', OPEN: 'status-onprogress' };
  return `<span class="status-pill ${map[status] || 'status-pending'}">${status}</span>`;
}

function jcFilterFormHtml() {
  return `
    <div class="bo-card">
      <div class="ci-grid">
        ${boFilterFieldHtml('Kode Join Cargo', `<input type="text" id="jcFilterCode" placeholder="Cari kode join cargo">`)}
        ${boFilterFieldHtml('Kapal', `<select id="jcFilterVessel"><option value="">Pilih Kapal</option></select>`)}
        ${boFilterFieldHtml('Status Order', `
          <select id="jcFilterStatus">
            <option value="ALL">Semua</option>
            <option value="OPEN">Terbuka</option>
            <option value="CLOSED">Ditutup</option>
          </select>
        `)}
      </div>
    </div>
    <div class="bo-toolbar-split">
      <button class="btn btn-outline btn-icon" onclick="jcSearch()">Cari</button>
      <button class="btn btn-simpan btn-icon" onclick="jcInitiate()">+ Inisiasi</button>
    </div>
  `;
}

function jcDetailRowHtml(row) {
  if (!row.members.length) return '';
  const memberRows = row.members.map(m => `
    <tr><td>${m.bookNumber}</td><td>${m.pbm}</td><td>${m.cargo}</td></tr>
  `).join('');
  return `
    <tr class="bo-detail-row" id="jc-detail-${row.code}" style="display:none;">
      <td colspan="10">
        <strong>Booking order tergabung dalam ${row.code}</strong>
        <table class="doc-table" style="margin-top:10px;">
          <thead><tr><th>Nomor Booking</th><th>PBM</th><th>Kargo</th></tr></thead>
          <tbody>${memberRows}</tbody>
        </table>
      </td>
    </tr>
  `;
}

function jcRowHtml(row) {
  const expandBtn = row.members.length
    ? `<button class="bo-expand-btn" onclick="jcToggleDetail('${row.code}', this)" title="Lihat detail">
         <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
       </button>`
    : '';
  return `
    <tr>
      <td>${row.code}</td>
      <td>${row.vessel}</td>
      <td>${row.vesselType}</td>
      <td>${row.shippingType}</td>
      <td>${row.pbm}</td>
      <td>${row.fc}</td>
      <td>${row.stowagePlan}</td>
      <td>${row.totalJoined}</td>
      <td>${row.available}</td>
      <td>${jcStatusPill(row.status)}</td>
      <td>${expandBtn}</td>
    </tr>
    ${jcDetailRowHtml(row)}
  `;
}

function jcPaginationHtml(total) {
  const start = total ? (jcCurrentPage - 1) * jcPageSize + 1 : 0;
  const end = Math.min(jcCurrentPage * jcPageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / jcPageSize));
  return `
    <div class="bo-pagination">
      <div class="bo-pagination-left">
        Tampilkan
        <select onchange="jcChangePageSize(this.value)">
          ${[10, 25, 50].map(n => `<option value="${n}" ${n === jcPageSize ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
        entri (Menampilkan ${start} sampai ${end} dari ${total} entri)
      </div>
      <div class="bo-pagination-nav">
        <button ${jcCurrentPage === 1 ? 'disabled' : ''} onclick="jcGoToPage(1)">«</button>
        <button ${jcCurrentPage === 1 ? 'disabled' : ''} onclick="jcGoToPage(${jcCurrentPage - 1})">‹</button>
        <button class="active">${jcCurrentPage}</button>
        <button ${jcCurrentPage === pageCount ? 'disabled' : ''} onclick="jcGoToPage(${jcCurrentPage + 1})">›</button>
        <button ${jcCurrentPage === pageCount ? 'disabled' : ''} onclick="jcGoToPage(${pageCount})">»</button>
      </div>
    </div>
  `;
}

function jcTableHtml(rows) {
  const start = (jcCurrentPage - 1) * jcPageSize;
  const pageRows = rows.slice(start, start + jcPageSize);
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead>
          <tr>
            <th>Kode Join Cargo</th><th>Kapal</th><th>Jenis Kapal</th><th>Jenis Pengiriman</th>
            <th>PBM</th><th>FC</th><th>Stowage Plan</th><th>Total Kargo Gabungan</th>
            <th>Kargo Tersedia</th><th>Status</th><th>Aksi</th>
          </tr>
        </thead>
        <tbody>${pageRows.length ? pageRows.map(jcRowHtml).join('') : `<tr><td colspan="11" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`}</tbody>
      </table>
      ${jcPaginationHtml(rows.length)}
    </div>
  `;
}

let jcFilteredData = JC_MOCK_DATA;

function renderBookingJoinCargo(contentEl) {
  jcFilteredData = JC_MOCK_DATA;
  jcCurrentPage = 1;
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Daftar Join Cargo</h1>
      <div class="breadcrumb">Shipping Order / Reguler <span class="current">/ Join Cargo</span></div>
    </div>
    ${jcFilterFormHtml()}
    ${jcTableHtml(jcFilteredData)}
  `;
  contentEl.scrollTop = 0;
}

function jcRefreshTable() {
  document.querySelector('.bo-table-wrap').outerHTML = jcTableHtml(jcFilteredData);
}

function jcSearch() {
  const term = (document.getElementById('jcFilterCode').value || '').trim().toLowerCase();
  const vessel = document.getElementById('jcFilterVessel').value;
  const status = document.getElementById('jcFilterStatus').value;
  jcFilteredData = JC_MOCK_DATA.filter(row => {
    const matchesTerm = !term || row.code.toLowerCase().includes(term);
    const matchesVessel = !vessel || row.vessel === vessel;
    const matchesStatus = status === 'ALL' || row.status === status;
    return matchesTerm && matchesVessel && matchesStatus;
  });
  jcCurrentPage = 1;
  jcRefreshTable();
}

function jcChangePageSize(value) {
  jcPageSize = parseInt(value, 10);
  jcCurrentPage = 1;
  jcRefreshTable();
}

function jcGoToPage(page) {
  jcCurrentPage = page;
  jcRefreshTable();
}

function jcToggleDetail(code, btn) {
  const row = document.getElementById(`jc-detail-${code}`);
  if (!row) return;
  const open = row.style.display !== 'none';
  row.style.display = open ? 'none' : 'table-row';
  btn.classList.toggle('open', !open);
}

function jcInitiate() {
  alert('Inisiasi Join Cargo — formulir akan segera hadir.');
}
