const BO_API_BASE = '/api/booking-order';
let BO_DATA = [];
let BO_FILTERED = [];
let BO_VIEW_MODE = 'table';
let BO_CAL_STATE = { mode: 'month', anchor: new Date() };

function boStatusClass(status) {
  const map = {
    REQUESTED: 'status-pending',
    FORM3D_REQUESTED: 'status-submitted',
    FORM3D_APPROVED: 'status-done',
    FORM3D_REJECTED: 'status-cancel',
    SUBMITTED: 'status-submitted',
    ONPROGRESS: 'status-onprogress',
    DONE: 'status-done',
    CANCEL: 'status-cancel',
  };
  return map[status] || 'status-pending';
}

function boStatusPill(status) {
  return `<span class="status-pill ${boStatusClass(status)}">${status}</span>`;
}

function boYesNoPill(value) {
  return value
    ? `<span class="yesno-pill yesno-yes" title="Ya">✓</span>`
    : `<span class="yesno-pill yesno-no" title="Tidak">✕</span>`;
}

function boFilterFieldHtml(label, inputHtml) {
  return `<div class="ci-field"><label>${label}</label>${inputHtml}</div>`;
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
          ${boFilterFieldHtml('Nomor Booking', `<input type="text" id="boFilterBookingNumber" class="master-safe" placeholder="Cari nomor booking">`)}
          ${boFilterFieldHtml('Tanggal Booking', `<input type="text" id="boFilterDate" class="master-safe" placeholder="dd-MM-yyyy - dd-MM-yyyy">`)}
          ${boFilterFieldHtml('Status Order', `
            <select id="boFilterStatus" class="master-safe">
              <option value="ALL">Semua</option>
              <option value="FORM3D_REQUESTED">Form 3D Requested</option>
              <option value="FORM3D_APPROVED">Form 3D Approved</option>
              <option value="FORM3D_REJECTED">Form 3D Rejected</option>
              <option value="ONPROGRESS">Sedang Berjalan</option>
              <option value="DONE">Selesai</option>
              <option value="CANCEL">Batal</option>
            </select>
          `)}
        </div>
        <div class="bo-section-title">Kapal &amp; Pihak Terkait</div>
        <div class="ci-grid" style="margin-bottom:24px;">
          ${boFilterFieldHtml('Kapal', `<select id="boFilterVessel" class="master-safe"><option value="">Pilih Vessel</option></select>`)}
          ${boFilterFieldHtml('Jenis Kapal', `<select id="boFilterVesselType" class="master-safe"><option value="ALL">Semua</option></select>`)}
          ${boFilterFieldHtml('Surveyor', `<select id="boFilterSurveyor" class="master-safe"><option value="">Pilih Klien</option></select>`)}
          ${boFilterFieldHtml('Unit FC', `<select id="boFilterUnitFc" class="master-safe"><option value="">Pilih Unit</option></select>`)}
        </div>
        <div class="bo-section-title">Penanganan</div>
        <div class="ci-grid">
          ${boFilterFieldHtml('Mooring', `<select id="boFilterMooring" class="master-safe"><option value="">Pilih Klien</option></select>`)}
          ${boFilterFieldHtml('Fender', `<select id="boFilterFender" class="master-safe"><option value="">Pilih Klien</option></select>`)}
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

function boRowHtml(row, index) {
  return `
    <tr>
      <td>${index + 1}</td>
      <td>${boStatusPill(row.status)}</td>
      <td>${row.shippingType}</td>
      <td>${row.vessel}</td>
      <td>${row.vesselType}</td>
      <td>${row.pbm}</td>
      <td>${row.bookNumber}</td>
      <td style="white-space:nowrap;">${row.eta}</td>
      <td>${row.cargoLoadingPlan}</td>
      <td>${row.finalCargo}</td>
      <td>${row.completedLoading || '<span class="bo-empty-cell">-</span>'}</td>
      <td>${boYesNoPill(row.joinCargo)}</td>
      <td>${row.joinCargoCode || '<span class="bo-empty-cell">-</span>'}</td>
      <td class="doc-actions">
        ${MASTER_VIEW_CUSTOMER_ID ? `
          <button class="doc-btn doc-btn-download bo-master-view-btn" title="Lihat Detail" onclick="boMasterView('${row.bookNumber}')">🗐</button>
        ` : `
          <button class="doc-btn doc-btn-upload" title="Edit Booking Order Form" onclick="boEditForm('${row.bookNumber}')">✎</button>
          <button class="doc-btn doc-btn-download" title="Edit Review" onclick="boEditReview('${row.bookNumber}')">🗐</button>
          ${row.status === 'REQUESTED' ? `<button class="doc-btn doc-btn-delete" title="Delete Booking Order" onclick="boDeleteRow('${row.bookNumber}')">🗑</button>` : ''}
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
            <th>#</th><th>Status</th><th>Jenis Pengiriman</th><th>Kapal</th><th>Jenis Kapal</th>
            <th>PBM</th><th>Nomor Booking</th><th>ETA</th><th>Rencana Muat</th>
            <th>Kargo Akhir</th><th>Pemuatan Selesai</th><th>Join Cargo</th><th>Kode Join Cargo</th><th>Aksi</th>
          </tr>
        </thead>
        <tbody>${rows.length ? rows.map(boRowHtml).join('') : `<tr><td colspan="14" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`}</tbody>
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
  const label = `${continuesBefore ? '← ' : ''}⛴ ${pcEscapeHtml(b.barge)}${continuesAfter ? ' →' : ''}`;
  return `<button type="button" class="bo-cal-bar" style="${style}" title="${pcEscapeHtml(b.barge)} (${pcEscapeHtml(span.row.vessel)}): ${pcEscapeHtml(b.date || '')} → ${pcEscapeHtml(b.eta || '')}" onclick="boCalOpenPopover(event,'barge','${span.row.bookNumber}',${span.bargeIndex})">${label}</button>`;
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
    <div class="bo-cal-popover-title">⛴ ${pcEscapeHtml(b.barge)}</div>
    <div class="bo-cal-popover-row"><span>Kapal</span><span>${pcEscapeHtml(row.vessel)}</span></div>
    <div class="bo-cal-popover-row"><span>Tugboat</span><span>${pcEscapeHtml(b.tug || '-')}</span></div>
    <div class="bo-cal-popover-row"><span>Cargo Plan</span><span>${b.plan ?? '-'} MT</span></div>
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
}

function boSearch() {
  const term = (document.getElementById('boFilterBookingNumber').value || '').trim().toLowerCase();
  const status = document.getElementById('boFilterStatus').value;
  BO_FILTERED = BO_DATA.filter(row => {
    const matchesTerm = !term || row.bookNumber.toLowerCase().includes(term);
    const matchesStatus = status === 'ALL' || row.status === status;
    return matchesTerm && matchesStatus;
  });
  boCalClosePopover();
  document.getElementById('boViewWrap').outerHTML = boViewHtml(BO_FILTERED);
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
  const headers = ['Status', 'Jenis Pengiriman', 'Kapal', 'Jenis Kapal', 'PBM', 'Nomor Booking', 'ETA', 'Rencana Muat', 'Kargo Akhir', 'Pemuatan Selesai', 'Join Cargo', 'Kode Join Cargo'];
  const rows = BO_DATA.map(r => [r.status, r.shippingType, r.vessel, r.vesselType, r.pbm, r.bookNumber, r.eta, r.cargoLoadingPlan, r.finalCargo, r.completedLoading, r.joinCargo ? 'Ya' : 'Tidak', r.joinCargoCode]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'booking-order-single-order.csv';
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
const BOF_CARGO_TYPES = ['Batu Bara', 'Nikel', 'Pupuk', 'Semen', 'Container', 'General Cargo'];
const BOF_AGENTS = ['PT. WAHYU LANGGENG', 'PT. SAMUDERA AGENCY', 'PT. PELAYARAN NUSANTARA'];
const BOF_SURVEYORS = ['PT. SUCOFINDO', 'PT. SURVEYOR INDONESIA', 'PT. GEOSERVICES'];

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

function bofMtInputHtml(id, value) {
  return `
    <div style="position:relative;">
      <input type="number" id="${id}" style="padding-right:44px;"${value ? ` value="${pcEscapeHtml(value)}"` : ''}>
      <span style="position:absolute;right:1px;top:1px;bottom:1px;background:#eef1f4;border-left:1px solid #cdd3d9;border-radius:0 4px 4px 0;display:flex;align-items:center;padding:0 12px;font-size:13px;color:#555;">MT</span>
    </div>
  `;
}

function bofVesselSectionHtml() {
  const vessels = [...new Set([...BO_DATA.map(r => r.vessel), ...BOF_VESSELS])];
  const p = BOF_STATE.prefill || {};
  return `
    <div class="bo-card">
      <div class="bof-section-title">Vessel</div>
      <div class="ci-grid">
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
        <div class="ci-field">
          <label>Last Port <span class="req">*</span> <a class="bof-link bof-hint-inline" onclick="bofAddLoadingPoint()">+ Tambah Port</a></label>
          <select id="bofLoadingPoint"><option value="">Pilih Port</option>${bofOptionsHtml(BOF_LOADING_POINTS.map(pt => pt.nama), p.loadingPoint)}</select>
        </div>
        ${bofFieldHtml('Country Destination', bofCountrySelectHtml(p.destinationNation), true)}
      </div>
      <div class="ci-grid" style="margin-bottom:22px;">
        ${bofFieldHtml('Shipping Destination', `<input type="text" id="bofShippingDestination" value="${p.destinationPort ? pcEscapeHtml(p.destinationPort) : ''}">`, true)}
        ${bofFieldHtml('Scope of Work', `
          <select id="bofScopeOfWork">
            <option value="LOADING"${(!p.scopeOfWork || p.scopeOfWork === 'LOADING') ? ' selected' : ''}>LOADING</option>
            <option value="DISCHARGING"${p.scopeOfWork === 'DISCHARGING' ? ' selected' : ''}>DISCHARGING</option>
            <option value="LOADING_DISCHARGING"${p.scopeOfWork === 'LOADING_DISCHARGING' ? ' selected' : ''}>LOADING &amp; DISCHARGING</option>
          </select>
        `, true)}
      </div>
      <div class="ci-grid ci-grid-4col">
        ${bofFieldHtml('Estimate Arrival', `<input type="text" id="bofEta" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="pcOpenDatePicker(this)" value="${p.eta ? pcEscapeHtml(p.eta) : ''}">`, true)}
        ${bofFieldHtml('Estimate Departure', `<input type="text" id="bofEtd" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="pcOpenDatePicker(this)" value="${p.etd ? pcEscapeHtml(p.etd) : ''}">`, true)}
        ${bofFieldHtml('Lay Can From', `<input type="text" id="bofLayCanFrom" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="pcOpenDatePicker(this)" value="${p.layCanFrom ? pcEscapeHtml(p.layCanFrom) : ''}">`, true)}
        ${bofFieldHtml('Lay Can to', `<input type="text" id="bofLayCanTo" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="pcOpenDatePicker(this)" value="${p.layCanTo ? pcEscapeHtml(p.layCanTo) : ''}">`, true)}
      </div>
    </div>
  `;
}

function bofCargoSectionHtml() {
  const p = BOF_STATE.prefill || {};
  return `
    <div class="bo-card">
      <div class="bof-section-title">Cargo</div>
      <div class="ci-grid" style="margin-bottom:22px;">
        ${bofFieldHtml('Kind of Cargo', `<select id="bofKindOfCargo"><option value="">Pilih Payload Type</option>${bofOptionsHtml(BOF_CARGO_TYPES, p.payloadType)}</select>`, true)}
        ${bofFieldHtml('Stowage Plan', bofMtInputHtml('bofStowagePlan', p.stowagePlan), true)}
      </div>
      <div class="ci-grid">
        ${bofFieldHtml('Agent', `<select id="bofAgent"><option value="">Pilih Agent</option>${bofOptionsHtml(BOF_AGENTS, p.agent)}</select>`, true)}
        ${bofFieldHtml('Surveyor', `<select id="bofSurveyor"><option value="">Pilih Client</option>${bofOptionsHtml(BOF_SURVEYORS, p.surveyor)}</select>`, true)}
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
      <input type="text" value="${pcEscapeHtml(row.value)}" placeholder="${isF3d ? 'DP-...' : 'SI-...'}" oninput="bofUpdateRowValue('${kind}', ${row.id}, this.value)">
      ${!isF3d ? `
        <input type="text" value="${pcEscapeHtml(row.consignee || '')}" placeholder="Consignee" oninput="bofUpdateRowField('${kind}', ${row.id}, 'consignee', this.value)">
        <input type="text" value="${pcEscapeHtml(row.notifyParty || '')}" placeholder="Notify Party" oninput="bofUpdateRowField('${kind}', ${row.id}, 'notifyParty', this.value)">
      ` : ''}
      <div class="bof-file-cell">
        ${row.fileName ? `
          <span class="bof-file-name"><span class="bof-file-badge">${pcEscapeHtml((row.fileName.split('.').pop() || '').toUpperCase())}</span>${pcEscapeHtml(row.fileName)}</span>
        ` : `<label class="bof-dropzone">Drop file or browse<input type="file" onchange="bofFileChange('${kind}', ${row.id}, this)"></label>`}
        <div class="bof-file-actions">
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
      <input type="text" placeholder="${isF3d ? 'DP-...' : 'SI-...'}" disabled>
      ${!isF3d ? `
        <input type="text" placeholder="Consignee" disabled>
        <input type="text" placeholder="Notify Party" disabled>
      ` : ''}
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
          ${!isF3d ? `<span>Consignee <span class="req">*</span></span><span>Notify Party <span class="req">*</span></span>` : ''}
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
        ${bofFieldHtml('GRT', `<input type="number" id="bvfGrt" value="${pcEscapeHtml(d.grt || '')}">`, true)}
        ${bofFieldHtml('Flag', bofCountrySelectHtml(d.flag), true)}
        ${bofFieldHtml('Kode IMO', `<input type="text" id="bvfKodeImo" value="${pcEscapeHtml(d.kodeImo || '')}">`, true)}
      </div>
      <div class="ci-grid ci-grid-4col" style="margin-bottom:22px;">
        ${bofFieldHtml('Tahun Dibuat', `<input type="number" id="bvfTahunDibuat" value="${pcEscapeHtml(d.tahunDibuat || '')}">`)}
        ${bofFieldHtml('Panjang Kapal (Meter)', `<input type="number" id="bvfPanjangKapal" value="${pcEscapeHtml(d.panjangKapal || '')}">`)}
        ${bofFieldHtml('Lebar Kapal (Meter)', `<input type="number" id="bvfLebarKapal" value="${pcEscapeHtml(d.lebarKapal || '')}">`)}
        ${bofFieldHtml('Draft Depan (Meter)', `<input type="number" id="bvfDraftDepan" value="${pcEscapeHtml(d.draftDepan || '')}">`)}
      </div>
      <div class="ci-grid ci-grid-4col">
        ${bofFieldHtml('Draft Belakang (Meter)', `<input type="number" id="bvfDraftBelakang" value="${pcEscapeHtml(d.draftBelakang || '')}">`)}
        ${bofFieldHtml('Call Sign', `<input type="text" id="bvfCallSign" value="${pcEscapeHtml(d.callSign || '')}">`)}
        ${bofFieldHtml('Deadweight Tonne (DWT)', `<input type="number" id="bvfDwt" value="${pcEscapeHtml(d.dwt || '')}">`)}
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
      <div class="breadcrumb"><a class="bof-link" onclick="renderBookingSingleOrder(document.getElementById('content'))">Shipping Order / Reguler / Order Tunggal</a> <a class="bof-link" onclick="renderBookingOrderForm(document.getElementById('content'))">/ Tambah</a> <span class="current">/ ${editing ? 'Edit Vessel' : 'Tambah Vessel'}</span></div>
    </div>
    ${bofVesselFormFieldsHtml(editing)}
    <div class="ci-actions">
      <button type="button" class="btn btn-outline" onclick="renderBookingOrderForm(document.getElementById('content'))">Kembali</button>
      <button type="button" class="btn btn-simpan" onclick="bofSaveVessel()">Simpan</button>
    </div>
  `;
}

async function bofSaveVessel() {
  const namaKapal = document.getElementById('bvfNamaKapal').value.trim();
  const grt = document.getElementById('bvfGrt').value.trim();
  const flag = document.getElementById('bofCountry').value.trim();
  const kodeImo = document.getElementById('bvfKodeImo').value.trim();
  if (!namaKapal || !grt || !flag || !kodeImo) {
    alert('Lengkapi Nama Kapal, GRT, Flag, dan Kode IMO terlebih dahulu.');
    return;
  }
  const payload = {
    namaKapal, grt, flag, kodeImo,
    tahunDibuat: document.getElementById('bvfTahunDibuat').value.trim(),
    panjangKapal: document.getElementById('bvfPanjangKapal').value.trim(),
    lebarKapal: document.getElementById('bvfLebarKapal').value.trim(),
    draftDepan: document.getElementById('bvfDraftDepan').value.trim(),
    draftBelakang: document.getElementById('bvfDraftBelakang').value.trim(),
    callSign: document.getElementById('bvfCallSign').value.trim(),
    dwt: document.getElementById('bvfDwt').value.trim(),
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
    await renderBookingOrderForm(document.getElementById('content'));
    const vesselSelect = document.getElementById('bofVessel');
    if (vesselSelect) vesselSelect.value = namaKapal;
    bofRefreshVesselEditBtn();
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan vessel: ' + err.message);
  }
}

function bofAddVessel() {
  renderVesselForm(document.getElementById('content'));
}

function bofEditVessel() {
  const namaKapal = document.getElementById('bofVessel')?.value;
  if (!namaKapal) return;
  renderVesselForm(document.getElementById('content'), namaKapal);
}

const BOF_LOADING_POINTS = [];

function bofLoadingPointFormFieldsHtml() {
  return `
    <div class="bo-card">
      <div class="bof-section-title">Port Info</div>
      <div class="ci-grid" style="margin-bottom:22px;">
        ${bofFieldHtml('Nama Port', `<input type="text" id="blpNama">`, true)}
        ${bofFieldHtml('Kode Port', `<input type="text" id="blpKode">`, true)}
      </div>
      <div class="ci-grid" style="margin-bottom:22px;">
        ${bofFieldHtml('Latitude', `<input type="text" id="blpLatitude">`)}
        ${bofFieldHtml('Longitude', `<input type="text" id="blpLongitude">`)}
      </div>
      <div class="ci-field">
        <label>Description</label>
        <textarea id="blpDescription"></textarea>
      </div>
    </div>
  `;
}

function renderLoadingPointForm(contentEl) {
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Port Form</h1>
      <div class="breadcrumb"><a class="bof-link" onclick="renderBookingOrderForm(document.getElementById('content'))">Port</a> <span class="current">/ Form</span></div>
    </div>
    ${bofLoadingPointFormFieldsHtml()}
    <div class="ci-actions">
      <button type="button" class="btn btn-outline" onclick="renderBookingOrderForm(document.getElementById('content'))">Kembali</button>
      <button type="button" class="btn btn-simpan" onclick="bofSaveLoadingPoint()">Simpan</button>
    </div>
  `;
}

async function bofSaveLoadingPoint() {
  const nama = document.getElementById('blpNama').value.trim();
  const kode = document.getElementById('blpKode').value.trim();
  if (!nama || !kode) {
    alert('Lengkapi Nama Port dan Kode Port terlebih dahulu.');
    return;
  }
  const payload = {
    nama, kode,
    latitude: document.getElementById('blpLatitude').value.trim(),
    longitude: document.getElementById('blpLongitude').value.trim(),
    description: document.getElementById('blpDescription').value.trim(),
  };
  try {
    const res = await apiFetch(`${BO_API_BASE}/loading-points`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    if (!BOF_LOADING_POINTS.some(p => p.nama === nama)) {
      BOF_LOADING_POINTS.push({ nama, kode });
    }
    await renderBookingOrderForm(document.getElementById('content'));
    const loadingPointSelect = document.getElementById('bofLoadingPoint');
    if (loadingPointSelect) loadingPointSelect.value = nama;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan loading point: ' + err.message);
  }
}

function bofAddLoadingPoint() {
  renderLoadingPointForm(document.getElementById('content'));
}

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
    if (!isF3d) {
      if (!row.consignee || !row.consignee.trim()) missing.push(`${label} #${i + 1}: Consignee`);
      if (!row.notifyParty || !row.notifyParty.trim()) missing.push(`${label} #${i + 1}: Notify Party`);
    }
    if (!row.file && !row.storedFilename) missing.push(`${label} #${i + 1}: File`);
  });
  return missing;
}

async function bofNextStep() {
  const vessel = document.getElementById('bofVessel').value;
  const eta = document.getElementById('bofEta').value.trim();
  const etd = document.getElementById('bofEtd').value.trim();
  const layCanFrom = document.getElementById('bofLayCanFrom').value.trim();
  const layCanTo = document.getElementById('bofLayCanTo').value.trim();
  const stowagePlan = document.getElementById('bofStowagePlan').value.trim();
  const scopeOfWork = document.getElementById('bofScopeOfWork').value;
  const payloadType = document.getElementById('bofKindOfCargo').value;
  const agent = document.getElementById('bofAgent').value;
  const surveyor = document.getElementById('bofSurveyor').value;
  const loadingPoint = document.getElementById('bofLoadingPoint').value;
  const destinationPort = document.getElementById('bofShippingDestination').value.trim();
  const destinationNation = document.getElementById('bofCountry').value;
  const vesselType = BOF_STATE.vesselType;

  const missing = [];
  if (!vessel) missing.push('Vessel');
  if (!vesselType) missing.push('Vessel Type');
  if (!loadingPoint) missing.push('Last Port');
  if (!destinationNation) missing.push('Country Destination');
  if (!destinationPort) missing.push('Shipping Destination');
  if (!scopeOfWork) missing.push('Scope of Work');
  if (!eta) missing.push('Estimate Arrival');
  if (!etd) missing.push('Estimate Departure');
  if (!layCanFrom) missing.push('Lay Can From');
  if (!layCanTo) missing.push('Lay Can to');
  if (!payloadType) missing.push('Kind of Cargo');
  if (!stowagePlan) missing.push('Stowage Plan');
  if (!agent) missing.push('Agent');
  if (!surveyor) missing.push('Surveyor');
  missing.push(...bofValidateRows('si'));
  missing.push(...bofValidateRows('f3d'));
  if (missing.length) {
    alert('Lengkapi field berikut terlebih dahulu:\n- ' + missing.join('\n- '));
    return;
  }

  const editingRow = BOF_STATE.editingBookNumber ? boFindRow(BOF_STATE.editingBookNumber) : null;
  const bookNumber = editingRow ? editingRow.bookNumber : bofGenerateBookNumber(vessel);
  const createdAt = editingRow ? boRowDetail(editingRow).createdAt : bofFormatNow();

  try {
    await bofUploadPendingRows(bookNumber, BOF_STATE.shippingInstructions);
    await bofUploadPendingRows(bookNumber, BOF_STATE.form3Ds);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengunggah file: ' + err.message);
    return;
  }
  const si = BOF_STATE.shippingInstructions[0] || null;
  const f3d = BOF_STATE.form3Ds[0] || null;

  BOR_STATE.bookNumber = bookNumber;
  BOR_STATE.createdAt = createdAt;
  const data = {
    bookNumber,
    createdAt,
    shipper: '',
    vessel,
    vesselGrt: BOF_VESSEL_GRT[vessel] || '',
    vesselLoa: '',
    vesselCategory: vesselType ? vesselType.toUpperCase() : '',
    surveyor,
    shippingType: destinationNation ? (destinationNation !== 'Indonesia' ? 'INTERNATIONAL' : 'DOMESTIK') : '',
    loadingPoint,
    destinationPort,
    destinationNation,
    eta,
    etd,
    layCanFrom,
    layCanTo,
    cargoLoadingPlan: editingRow ? boRowDetail(editingRow).cargoLoadingPlan : '',
    stowagePlan: stowagePlan ? Number(stowagePlan).toFixed(2) : '',
    scopeOfWork,
    payloadType,
    agent,
    commencedLoading: '',
    loadingDuration: '0',
    siNumber: si ? si.value : '',
    siFileId: si ? si.id : null,
    f3dNumber: f3d ? f3d.value : '',
    f3dFileId: f3d ? f3d.id : null,
  };

  const payload = {
    bookNumber,
    status: editingRow ? (editingRow.status || 'REQUESTED') : 'REQUESTED',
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
      surveyorPic: editingRow ? { ...boRowReview(editingRow).surveyorPic } : { name: '', contact: '' },
      barges: editingRow ? boRowReview(editingRow).barges.map(b => ({ ...b })) : [],
      shippingInstructions: boSerializeRows(BOF_STATE.shippingInstructions),
      form3Ds: boSerializeRows(BOF_STATE.form3Ds),
      vesselType,
    },
  };

  try {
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
    BOR_STATE.data = savedRow.detail;
    BOR_STATE.status = savedRow.status;
    BOR_STATE.partner = { ...savedRow.review.partner };
    BOR_STATE.surveyorPic = { ...savedRow.review.surveyorPic };
    BOR_STATE.barges = (savedRow.review.barges || []).map(b => ({ ...b }));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan booking order: ' + err.message);
    return;
  }
  renderBookingOrderReview(document.getElementById('content'));
}

function boFindRow(bookNumber) {
  return BO_DATA.find(r => r.bookNumber === bookNumber);
}

// Master-mode Aksi button: jump straight to the read-only order detail (mirrors
// tongkangOpenDetail in tongkang.js) instead of the editable review page.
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
  // Lets borSendForm3DDecision() re-render through whichever Master entry point got here
  // (this one, or tongkangOpenDetail) instead of hardcoding a single navigation path back.
  BOR_STATE.masterRefresh = () => boMasterView(bookNumber);

  const customer = MASTER_CUSTOMERS_CACHE.find(c => c.id === MASTER_VIEW_CUSTOMER_ID);
  const customerName = customer ? customer.name : '';
  const safeName = customerName.replace(/'/g, "\\'");

  const contentEl = document.getElementById('content');
  contentEl.innerHTML = `
    <div class="page-head">
      <div class="breadcrumb"><a href="#" onclick="masterDrillInto(${MASTER_VIEW_CUSTOMER_ID}, '${safeName}', 'booking-order'); return false;">Pelanggan / ${pcEscapeHtml(customerName)}</a> <span class="current">/ ${pcEscapeHtml(row.bookNumber)}</span></div>
    </div>
    <div class="master-readonly-banner">Hanya baca — melihat ${pcEscapeHtml(customerName)} sebagai Master</div>
    <div id="boMasterViewContent"></div>
  `;

  const detailEl = document.getElementById('boMasterViewContent');
  renderBookingOrderReview(detailEl);
  detailEl.querySelectorAll('button, input, textarea, select').forEach(el => {
    // .bor-master-action: Approve/Reject + Percakapan input — Master's one write
    // exception (docs/adr/0006...) stays enabled even though everything else here is read-only.
    if (el.closest('.bor-doc-row') || el.closest('.bor-master-action')) return;
    el.disabled = true;
  });
}

async function boDeleteRow(bookNumber) {
  if (!(await confirm(`Hapus Booking Order ${bookNumber}?`))) return;
  try {
    const res = await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const idx = BO_DATA.findIndex(r => r.bookNumber === bookNumber);
    if (idx !== -1) BO_DATA.splice(idx, 1);
    renderBookingSingleOrder(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menghapus: ' + err.message);
  }
}

function boRowDetail(row) {
  if (!row.detail) {
    row.detail = {
      bookNumber: row.bookNumber, createdAt: '', shipper: '', vessel: row.vessel, vesselGrt: '', vesselLoa: '',
      vesselCategory: row.vesselType, surveyor: '', shippingType: row.shippingType, loadingPoint: '',
      destinationPort: '', destinationNation: '', eta: row.eta, etd: '', cargoLoadingPlan: row.cargoLoadingPlan,
      stowagePlan: '', scopeOfWork: '', payloadType: '', commencedLoading: row.completedLoading || '',
      loadingDuration: '0', siNumber: '', siFileId: null, f3dNumber: '', f3dFileId: null,
    };
  }
  return row.detail;
}

function boRowReview(row) {
  if (!row.review) {
    row.review = {
      partner: { craneType: '', pbm: '', floatingCrane: '' },
      surveyorPic: { name: '', contact: '' },
      barges: [],
      shippingInstructions: [],
      form3Ds: [],
      vesselType: row.vesselType || '',
    };
  }
  return row.review;
}

function borSyncRowSnapshot() {
  const row = boFindRow(BOR_STATE.bookNumber);
  if (!row) return;
  row.review = {
    ...boRowReview(row),
    partner: { ...BOR_STATE.partner },
    surveyorPic: { ...BOR_STATE.surveyorPic },
    barges: BOR_STATE.barges.map(b => ({ ...b })),
  };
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
  status: 'REQUESTED',
  data: null,
  partner: { craneType: '', pbm: '', floatingCrane: '' },
  surveyorPic: { name: '', contact: '' },
  barges: [],
};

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
  return `
    <div class="bor-header">
      <div class="bor-header-left">
        <div class="bor-eyebrow">BOOKING ORDER</div>
        <div class="bor-booking-number">${pcEscapeHtml(d.bookNumber)}</div>
        <div class="bor-created">Created ${pcEscapeHtml(d.createdAt)}</div>
      </div>
      <div class="bor-header-right">
        <div class="bor-header-stat">
          <div class="bor-header-stat-label">TOTAL CARGO</div>
          <div class="bor-header-stat-value">${borThousands(d.cargoLoadingPlan)}<span class="bor-unit-light">MT</span></div>
        </div>
        <div class="bor-header-divider"></div>
        <div class="bor-header-stat">
          <div class="bor-header-stat-label">STATUS</div>
          <span class="bor-status-pill"><span class="bor-status-dot"></span>${pcEscapeHtml(BOR_STATE.status)}</span>
        </div>
      </div>
    </div>
  `;
}

// CONTEXT.md "Form 3D": Valid defaults Pending, flips to Valid only via Master's
// order-level approve action (docs/adr/0006...) — shown here for the first Form3D row,
// same single-row-display convention as siNumber/f3dNumber above.
function borValidPill() {
  const row = boFindRow(BOR_STATE.bookNumber);
  const f3d = row ? (boRowReview(row).form3Ds || [])[0] : null;
  const v = (f3d && f3d.valid) || 'Pending';
  return `<span class="status-pill ${v === 'Valid' ? 'status-done' : 'status-pending'}">${pcEscapeHtml(v)}</span>`;
}

function borDetailGridHtml(d) {
  return `
    <div class="bor-card">
      <div class="bor-detail-grid">
        <div class="bor-group-header">PARTIES &amp; VESSEL</div>
        ${borCell('Shipper', borVal(d.shipper))}
        ${borCell('Vessel', `${borVal(d.vessel)}<span class="bor-sub">GRT ${pcEscapeHtml(d.vesselGrt || '—')} &middot; LOA ${pcEscapeHtml(d.vesselLoa || '—')}</span>`)}
        ${borCell('Vessel Category', `<span class="bor-chip">${pcEscapeHtml(d.vesselCategory)}</span>`)}
        ${borCell('Surveyor', borVal(d.surveyor), { noBorderRight: true })}

        <div class="bor-group-header">ROUTE</div>
        ${borCell('Shipping Type', borVal(d.shippingType))}
        ${borCell('Loading Point', borVal(d.loadingPoint))}
        ${borCell('Destination Port', borVal(d.destinationPort))}
        ${borCell('Destination Nation', borVal(d.destinationNation), { noBorderRight: true })}

        <div class="bor-group-header">SCHEDULE &amp; CARGO</div>
        ${borCell('ETA', borVal(d.eta, true))}
        ${borCell('ETD', borVal(d.etd, true))}
        ${borCell('Cargo Loading Plan', borMtVal(d.cargoLoadingPlan))}
        ${borCell('Stowage Plan', borMtVal(d.stowagePlan), { noBorderRight: true })}
        ${borCell('Scope of Work', borVal(d.scopeOfWork))}
        ${borCell('Payload Type', borVal(d.payloadType))}
        ${borCell('Commenced Loading - Complete Loading', borVal(d.commencedLoading))}
        ${borCell('Loading Duration (Hour)', borVal(d.loadingDuration), { noBorderRight: true })}

        <div class="bor-group-header">DOCUMENTS</div>
        <div class="bor-doc-row">
          <div>
            <div class="bor-label">Shipping Instruction Number</div>
            <div class="bor-value bor-mono" style="margin-top:7px;">${pcEscapeHtml(d.siNumber)}</div>
          </div>
          <button type="button" class="bor-btn bor-btn-outline" onclick="borDownloadSi()">&darr; Download</button>
        </div>
        <div class="bor-doc-row">
          <div>
            <div class="bor-label">Form 3D Number</div>
            <div class="bor-value bor-mono" style="margin-top:7px;">${pcEscapeHtml(d.f3dNumber || '')} ${borValidPill()}</div>
          </div>
          <button type="button" class="bor-btn bor-btn-outline" onclick="borDownloadF3d()">&darr; Download</button>
        </div>
      </div>
    </div>
  `;
}

function borDownloadSi() {
  const row = boFindRow(BOR_STATE.bookNumber);
  const review = row ? boRowReview(row) : null;
  const si = review && BOR_STATE.data.siFileId != null
    ? review.shippingInstructions.find(r => r.id === BOR_STATE.data.siFileId)
    : null;
  if (si && si.storedFilename) {
    window.open(boFileUrl(si.storedFilename, si.fileName), '_blank');
  } else {
    alert('Belum ada file Shipping Instruction yang diunggah.');
  }
}

function borDownloadF3d() {
  const row = boFindRow(BOR_STATE.bookNumber);
  const review = row ? boRowReview(row) : null;
  const f3d = review && BOR_STATE.data.f3dFileId != null
    ? review.form3Ds.find(r => r.id === BOR_STATE.data.f3dFileId)
    : null;
  if (f3d && f3d.storedFilename) {
    window.open(boFileUrl(f3d.storedFilename, f3d.fileName), '_blank');
  } else {
    alert('Belum ada file Form 3D yang diunggah.');
  }
}

function borSurveyorCardHtml(d) {
  return `
    <div class="bor-card">
      <div class="bor-panel-title-row"><div class="bor-panel-title">Surveyor On Boat</div></div>
      <div class="bor-surveyor-grid">
        <div class="bor-th">Company</div><div class="bor-th">PIC Name</div><div class="bor-th">PIC Contact</div>
        <div class="bor-td">${borVal(d.surveyor)}</div>
        <div class="bor-td">${borVal(BOR_STATE.surveyorPic.name)}</div>
        <div class="bor-td">${borVal(BOR_STATE.surveyorPic.contact)}</div>
      </div>
    </div>
  `;
}

const BOR_CRANE_TYPES = ['Floating Loading Facility', 'Floating Crane', 'Grab Ship Unloader'];
const BOR_PBM_LIST = ['PT. PERUSAHAAN BONGKAR MUAT PUTRALINTAS MANDIRITAMA', 'PT. SURJA KARJA MARUBHENI (SUKAMARU)', 'PT MAESTRO LOGISTIC SAMBOJA'];
const BOR_FC_LIST = ['PT IMC PELITA LOGISTIK', 'PT Pelayaran Sinar Shipping Indonesia', 'WHS Maritime Investments'];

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
  return `
    <div class="bor-card" id="borPartnerCard">
      <div class="bor-panel-title-row">
        <div><span class="bor-panel-title">Partner Assignment</span><span class="bor-panel-subtitle">Please fill all required form below</span></div>
        <div class="bor-panel-helper">Silahkan ( <a onclick="borRegisterFloatingCrane()">klik disini</a> ) jika floating crane belum terdaftar.</div>
      </div>
      <div class="bor-form-body">
        <div class="bor-form-field bor-span-2">
          <label>Crane Type</label>
          ${borClearableSelectHtml('craneType', BOR_CRANE_TYPES, 'Pilih Crane Type', p.craneType)}
        </div>
        <div class="bor-form-field">
          <label>PBM</label>
          ${borClearableSelectHtml('pbm', BOR_PBM_LIST, 'Pilih PBM', p.pbm)}
        </div>
        <div class="bor-form-field">
          <label>Floating Crane</label>
          ${borClearableSelectHtml('floatingCrane', BOR_FC_LIST, 'Pilih Floating Crane', p.floatingCrane)}
        </div>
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

function borRegisterFloatingCrane() {
  alert('Pendaftaran Floating Crane baru — segera hadir.');
}

function borBargeHeaderHtml() {
  return `
    <div class="bor-th">Tugboat Name</div>
    <div class="bor-th">Barge Name</div>
    <div class="bor-th">Departure</div>
    <div class="bor-th">Departure Time</div>
    <div class="bor-th" style="justify-content:flex-end;display:flex;">Plan</div>
    <div class="bor-th">ETA</div>
    <div class="bor-th" style="text-align:center;">LHV</div>
    <div class="bor-th" style="text-align:center;">COA</div>
    <div class="bor-th"></div>
  `;
}

function borBargeRowHtml(b, i) {
  const even = i % 2 === 1;
  return `
    <div class="${even ? 'bor-barge-row-even' : ''}" style="display:contents;">
      <div class="bor-td bor-td-tugboat">${pcEscapeHtml(b.tug)}</div>
      <div class="bor-td">${pcEscapeHtml(b.barge)}</div>
      <div class="bor-td">${b.dep ? pcEscapeHtml(b.dep) : '<span class="bor-empty-dash">&mdash;</span>'}</div>
      <div class="bor-td bor-td-mono">${pcEscapeHtml(b.date)}</div>
      <div class="bor-td bor-td-plan">${borThousands(b.plan)}</div>
      <div class="bor-td bor-td-mono">${pcEscapeHtml(b.eta)}</div>
      <div class="bor-td bor-td-center">${b.lhv ? `<span class="bor-download" style="cursor:pointer;" title="Unduh LHV" onclick="borDownloadBargeFile(${i},'lhv')">&darr;</span>` : `<span class="bor-empty-dash">&mdash;</span>`}</div>
      <div class="bor-td bor-td-center">${b.coa ? `<span class="bor-download" style="cursor:pointer;" title="Unduh COA" onclick="borDownloadBargeFile(${i},'coa')">&darr;</span>` : `<span class="bor-empty-dash">&mdash;</span>`}</div>
      <div class="bor-td bor-actions-cell">
        <button type="button" class="bor-btn bor-btn-outline bor-btn-small" onclick="borEditBarge(${i})">Edit</button>
        <button type="button" class="bor-btn bor-btn-danger-outline bor-btn-small" onclick="borRemoveBarge(${i})">Remove</button>
      </div>
    </div>
  `;
}

function borBargeBodyHtml() {
  if (!BOR_STATE.barges.length) return `<div class="bor-empty-row">No barge trips added yet.</div>`;
  return BOR_STATE.barges.map(borBargeRowHtml).join('');
}

function borBargeCardHtml() {
  return `
    <div class="bor-card">
      <div class="bor-table-head-row">
        <div><span class="bor-panel-title">Barge Schedule</span><span class="bor-count-chip" id="borBargeCount">${BOR_STATE.barges.length} trips</span></div>
        <button type="button" class="bor-btn bor-btn-solid" onclick="borAddBarge()">+ Add</button>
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

function borDownloadBargeFile(i, kind) {
  const b = BOR_STATE.barges[i];
  if (!b) return;
  const file = kind === 'lhv' ? b.lhvFile : b.coaFile;
  if (file) {
    const url = URL.createObjectURL(file);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  const storedFilename = kind === 'lhv' ? b.lhvStoredFilename : b.coaStoredFilename;
  const fileName = kind === 'lhv' ? b.lhvFileName : b.coaFileName;
  if (storedFilename) {
    window.open(boFileUrl(storedFilename, fileName), '_blank');
  } else {
    alert('File tidak tersedia.');
  }
}

const BOR_JETTIES = ['PT Mitra Terminal Kaltim Dermaga 2', 'Loa Kulu Coal Terminal', 'LOA GAGAK COAL TERMINAL'];

function borBargeModalHtml(editIndex) {
  const b = (editIndex !== null && editIndex !== undefined) ? BOR_STATE.barges[editIndex] : null;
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
              <input type="text" id="borModalTug" placeholder="ex: Pier Pressure" value="${b ? pcEscapeHtml(b.tug) : ''}">
            </div>
            <div class="ci-field">
              <label>Barge Name</label>
              <input type="text" id="borModalBarge" placeholder="ex: Unsinkable II" value="${b ? pcEscapeHtml(b.barge) : ''}">
            </div>
            <div class="ci-field">
              <label>Cargo Plan</label>
              <div style="position:relative;">
                <input type="number" id="borModalPlan" style="padding-right:44px;" value="${b ? b.plan : ''}">
                <span style="position:absolute;right:1px;top:1px;bottom:1px;background:#eef1f4;border-left:1px solid #cdd3d9;border-radius:0 4px 4px 0;display:flex;align-items:center;padding:0 12px;font-size:13px;color:#555;">MT</span>
              </div>
            </div>
            <div class="ci-field">
              <label>Departure</label>
              <select id="borModalDep">
                <option value="">Pilih Jetty</option>
                ${BOR_JETTIES.map(j => `<option value="${pcEscapeHtml(j)}"${b && b.dep === j ? ' selected' : ''}>${pcEscapeHtml(j)}</option>`).join('')}
              </select>
            </div>
            <div class="ci-field">
              <label>Departure Time</label>
              <input type="text" id="borModalDate" readonly placeholder="dd-MM-yyyy HH:mm:ss" value="${b ? pcEscapeHtml(b.date) : ''}" onclick="pcOpenDatePicker(this, {withTime: true})">
            </div>
            <div class="ci-field">
              <label>ETA</label>
              <input type="text" id="borModalEta" readonly placeholder="dd-MM-yyyy HH:mm:ss" value="${b ? pcEscapeHtml(b.eta) : ''}" onclick="pcOpenDatePicker(this, {withTime: true})">
            </div>
          </div>
          <div class="ci-grid pc-modal-grid" style="padding-top:0;flex-shrink:0;">
            <div class="ci-field">
              <label>LHV File</label>
              <input type="file" id="borModalLhv" accept="application/pdf" onchange="borBargeFileChange('lhv')">
            </div>
            <div class="ci-field">
              <label>Draft Survey File</label>
              <input type="file" id="borModalCoa" accept="application/pdf" onchange="borBargeFileChange('coa')">
            </div>
          </div>
          <div class="pc-modal-grid" id="borPreviewRow" style="padding-top:0;display:none;gap:40px;flex:1;min-height:0;">
            <div class="pc-modal-preview" id="borLhvPreviewWrap" style="flex:1;min-height:0;">
              <label>Pratinjau LHV</label>
              <div class="pc-modal-preview-placeholder">No file</div>
              <iframe id="borLhvPreview"></iframe>
            </div>
            <div class="pc-modal-preview" id="borCoaPreviewWrap" style="flex:1;min-height:0;">
              <label>Pratinjau Draft Survey</label>
              <div class="pc-modal-preview-placeholder">No file</div>b
              <iframe id="borCoaPreview"></iframe>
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

let borLhvPreviewUrl = null;
let borCoaPreviewUrl = null;

function borShowBargePreview(kind, file) {
  const wrap = document.getElementById(kind === 'lhv' ? 'borLhvPreviewWrap' : 'borCoaPreviewWrap');
  const frame = document.getElementById(kind === 'lhv' ? 'borLhvPreview' : 'borCoaPreview');
  if (!wrap || !frame) return;
  const url = URL.createObjectURL(file);
  if (kind === 'lhv') {
    if (borLhvPreviewUrl) URL.revokeObjectURL(borLhvPreviewUrl);
    borLhvPreviewUrl = url;
  } else {
    if (borCoaPreviewUrl) URL.revokeObjectURL(borCoaPreviewUrl);
    borCoaPreviewUrl = url;
  }
  frame.src = `${url}#view=FitH`;
  wrap.classList.add('pc-modal-preview-visible');
  document.getElementById('borBargeModalOverlay')?.classList.add('bor-has-preview');
  document.getElementById('borPreviewRow').style.display = 'flex';
}

function borBargeFileChange(kind) {
  const file = document.getElementById(kind === 'lhv' ? 'borModalLhv' : 'borModalCoa').files[0];
  if (file && file.type === 'application/pdf') {
    borShowBargePreview(kind, file);
    return;
  }
  const wrap = document.getElementById(kind === 'lhv' ? 'borLhvPreviewWrap' : 'borCoaPreviewWrap');
  const frame = document.getElementById(kind === 'lhv' ? 'borLhvPreview' : 'borCoaPreview');
  frame.src = '';
  wrap.classList.remove('pc-modal-preview-visible');
  const stillHasPreview = document.getElementById('borLhvPreviewWrap').classList.contains('pc-modal-preview-visible')
    || document.getElementById('borCoaPreviewWrap').classList.contains('pc-modal-preview-visible');
  document.getElementById('borBargeModalOverlay')?.classList.toggle('bor-has-preview', stillHasPreview);
  document.getElementById('borPreviewRow').style.display = stillHasPreview ? 'flex' : 'none';
}

function borOpenBargeModal(editIndex) {
  document.body.insertAdjacentHTML('beforeend', borBargeModalHtml(editIndex));
  const existing = (editIndex !== null && editIndex !== undefined) ? BOR_STATE.barges[editIndex] : null;
  if (existing) {
    if (existing.lhvFile && existing.lhvFile.type === 'application/pdf') borShowBargePreview('lhv', existing.lhvFile);
    if (existing.coaFile && existing.coaFile.type === 'application/pdf') borShowBargePreview('coa', existing.coaFile);
  }
}

function borCloseBargeModal() {
  document.getElementById('borBargeModalOverlay')?.remove();
  if (borLhvPreviewUrl) { URL.revokeObjectURL(borLhvPreviewUrl); borLhvPreviewUrl = null; }
  if (borCoaPreviewUrl) { URL.revokeObjectURL(borCoaPreviewUrl); borCoaPreviewUrl = null; }
}

function borSaveBargeModal(editIndex) {
  const tug = document.getElementById('borModalTug').value.trim();
  const barge = document.getElementById('borModalBarge').value.trim();
  const plan = document.getElementById('borModalPlan').value.trim();
  const dep = document.getElementById('borModalDep').value;
  const date = document.getElementById('borModalDate').value.trim();
  const eta = document.getElementById('borModalEta').value.trim();
  const lhvFile = document.getElementById('borModalLhv').files[0] || null;
  const coaFile = document.getElementById('borModalCoa').files[0] || null;
  if (!tug || !barge || !plan || !date || !eta) {
    alert('Lengkapi Tugboat Name, Barge Name, Cargo Plan, Departure Time, dan ETA terlebih dahulu.');
    return;
  }
  const existing = (editIndex !== null && editIndex !== undefined) ? BOR_STATE.barges[editIndex] : null;
  const entry = {
    tug, barge, dep, date, eta,
    plan: Number(plan) || 0,
    lhv: !!(lhvFile || (existing && existing.lhv)),
    coa: !!(coaFile || (existing && existing.coa)),
    lhvFile: lhvFile || (existing ? existing.lhvFile : null),
    coaFile: coaFile || (existing ? existing.coaFile : null),
    lhvFileName: lhvFile ? lhvFile.name : (existing ? existing.lhvFileName : ''),
    coaFileName: coaFile ? coaFile.name : (existing ? existing.coaFileName : ''),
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
  const planSum = BOR_STATE.barges.reduce((s, b) => s + (Number(b.plan) || 0), 0);
  const cargoTarget = Number(d.cargoLoadingPlan) || 0;
  const diff = planSum - cargoTarget;
  const noteHtml = diff === 0
    ? `<span class="bor-footer-note">&middot; matches Cargo Loading Plan</span>`
    : `<span class="bor-footer-note bor-mismatch">&middot; ${diff > 0 ? 'exceeds' : 'short of'} Cargo Loading Plan by ${borThousands(Math.abs(diff))} MT</span>`;
  const primary = borPrimaryAction(BOR_STATE.status);
  return `
    <div class="bor-footer" id="borFooter">
      <div class="bor-footer-left">
        <span class="bor-footer-label">Total Cargo</span>
        <span class="bor-footer-value">${borThousands(planSum)} MT</span>
        ${noteHtml}
      </div>
      <div class="bor-footer-actions">
        <button type="button" class="btn btn-outline" onclick="borSaveOrder()">Save</button>
        <button type="button" class="bor-btn bor-btn-solid" onclick="borSubmitOrder('${primary.target}')">${primary.label}</button>
      </div>
    </div>
  `;
}

function borRefreshFooter() {
  const footer = document.getElementById('borFooter');
  if (footer && BOR_STATE.data) footer.outerHTML = borFooterHtml(BOR_STATE.data);
}

function borSerializeBarges(barges) {
  return barges.map(b => ({
    tug: b.tug, barge: b.barge, dep: b.dep, date: b.date, eta: b.eta, plan: b.plan,
    lhv: !!(b.lhvFile || b.lhvStoredFilename || b.lhv),
    coa: !!(b.coaFile || b.coaStoredFilename || b.coa),
    lhvFileName: b.lhvFileName || '',
    coaFileName: b.coaFileName || '',
    lhvStoredFilename: b.lhvStoredFilename || null,
    coaStoredFilename: b.coaStoredFilename || null,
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
  }
}

async function borPersistOrder(statusOverride) {
  const bookNumber = BOR_STATE.data.bookNumber;
  const row = boFindRow(bookNumber);
  const review = row ? boRowReview(row) : { shippingInstructions: [], form3Ds: [], vesselType: '' };
  await borUploadPendingBargeFiles(bookNumber);
  const payload = {
    bookNumber,
    status: statusOverride || (row ? row.status : 'REQUESTED'),
    shippingType: BOR_STATE.data.shippingType,
    vessel: BOR_STATE.data.vessel,
    vesselType: review.vesselType || '',
    pbm: statusOverride === 'SUBMITTED' ? (BOR_STATE.partner.pbm || '-') : (row ? row.pbm : '-'),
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
      form3Ds: review.form3Ds || [],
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

// targetStatus: 'FORM3D_REQUESTED' (Request Form 3D Approval) or 'SUBMITTED' (Submit Order,
// only reachable once Master has set FORM3D_APPROVED — see docs/adr/0006...)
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

// Booking Order status lifecycle (docs/adr/0006-form3d-approval-narrow-exception-to-master-read-only.md):
// REQUESTED -> FORM3D_REQUESTED -> FORM3D_APPROVED|FORM3D_REJECTED -> SUBMITTED -> ONPROGRESS -> DONE|CANCEL
function borPrimaryAction(status) {
  if (status === 'FORM3D_APPROVED') return { label: 'Submit Order', target: 'SUBMITTED' };
  if (status === 'REQUESTED' || status === 'FORM3D_REJECTED') return { label: 'Request Form 3D Approval', target: 'FORM3D_REQUESTED' };
  return { label: 'Submit Order', target: 'SUBMITTED' };
}

// Master's one write action (docs/adr/0006...) — only rendered for Master, only while
// a decision is actually pending. `.bor-master-action` is the escape hatch boMasterView's
// disable-everything pass (below) leaves alone.
function borMasterDecisionHtml() {
  if (!MASTER_VIEW_CUSTOMER_ID || BOR_STATE.status !== 'FORM3D_REQUESTED') return '';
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

function borFormatChatTime(iso) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString();
}

function borChatMessagesHtml(messages) {
  if (!messages.length) return `<div class="bor-chat-empty">Belum ada percakapan.</div>`;
  return messages.map(m => `
    <div class="bor-chat-msg bor-chat-${m.senderRole === 'master' ? 'master' : 'customer'}">
      <div class="bor-chat-meta"><strong>${pcEscapeHtml(m.senderName)}</strong> <span class="bor-chat-time">${pcEscapeHtml(borFormatChatTime(m.at))}</span></div>
      <div class="bor-chat-text">${pcEscapeHtml(m.text)}</div>
    </div>
  `).join('');
}

// Percakapan (docs/adr/0006... + CONTEXT.md) — one thread per Booking Order, visible
// from first FORM3D_REQUESTED onward, open to Customer and Master alike, never
// itself a status-changing action.
function borChatHtml() {
  if (BOR_STATE.status === 'REQUESTED') return '';
  const row = boFindRow(BOR_STATE.bookNumber);
  const messages = row ? (boRowReview(row).chatMessages || []) : [];
  return `
    <div class="bor-card bor-master-action">
      <div class="bor-group-header">PERCAKAPAN</div>
      <div class="bor-chat-list" id="borChatList">${borChatMessagesHtml(messages)}</div>
      <div class="bor-chat-input-row">
        <input type="text" id="borChatInput" placeholder="Tulis pesan...">
        <button type="button" class="bor-btn bor-btn-solid" onclick="borSendChat()">Kirim</button>
      </div>
    </div>
  `;
}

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
    if (listEl) listEl.innerHTML = borChatMessagesHtml(chatMessages);
    if (input) input.value = '';
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengirim pesan: ' + err.message);
  }
}

async function borSendForm3DDecision(decision, message) {
  const bookNumber = BOR_STATE.bookNumber;
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/form3d-decision`), {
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
  if (!(await confirm('Setujui Form 3D untuk booking order ini? Semua dokumen Form 3D akan ditandai Valid.'))) return;
  borSendForm3DDecision('APPROVED');
}

function borReject() {
  const input = document.getElementById('borChatInput');
  const message = (input ? input.value : '').trim();
  if (!message) {
    alert('Tulis pesan penjelasan di Percakapan sebelum menolak.');
    return;
  }
  borSendForm3DDecision('REJECTED', message);
}

function renderBookingOrderReview(contentEl) {
  const d = BOR_STATE.data;
  contentEl.innerHTML = `
    <div class="bor-page">
      ${borHeaderHtml(d)}
      ${borDetailGridHtml(d)}
      <div class="bor-two-col">
        ${borSurveyorCardHtml(d)}
        ${borPartnerCardHtml()}
      </div>
      ${borBargeCardHtml()}
      ${borMasterDecisionHtml()}
      ${borChatHtml()}
      ${borFooterHtml(d)}
    </div>
  `;
  // Locked while awaiting Master's Form 3D decision (docs/adr/0006...) — Customer
  // can read/download and still use Percakapan, but can't edit or resubmit.
  if (!MASTER_VIEW_CUSTOMER_ID && BOR_STATE.status === 'FORM3D_REQUESTED') {
    contentEl.querySelectorAll('button, input, textarea, select').forEach(el => {
      if (el.closest('.bor-doc-row') || el.closest('.bor-master-action')) return;
      el.disabled = true;
    });
  }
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

async function renderBookingOrderForm(contentEl, editRow) {
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Booking Order</h1>
      <div class="breadcrumb">Shipping Order / Reguler / Order Tunggal</div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  await bofLoadMasters();
  if (editRow) {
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
      <div class="breadcrumb"><a class="bof-link" onclick="renderBookingSingleOrder(document.getElementById('content'))">Shipping Order / Reguler / Order Tunggal</a> <span class="current">/ ${editRow ? 'Edit' : 'Tambah'}</span></div>
    </div>
    <div class="bo-section-title" style="font-size:16px;">Booking Order Form</div>
    ${bofVesselSectionHtml()}
    ${bofRouteScheduleSectionHtml()}
    ${bofCargoSectionHtml()}
    ${bofRowListHtml('si')}
    ${bofRowListHtml('f3d')}
    <div class="ci-actions">
      <button type="button" class="btn btn-outline" onclick="renderBookingSingleOrder(document.getElementById('content'))">Batal</button>
      <button type="button" class="btn btn-next" onclick="bofNextStep()">Next Step</button>
    </div>
  `;
}

function boEditForm(bookNumber) {
  const row = boFindRow(bookNumber);
  if (!row) return;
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
