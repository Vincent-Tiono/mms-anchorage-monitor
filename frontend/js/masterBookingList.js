// Master "Daftar Booking": every Shipper's Booking Orders in one table (CONTEXT.md).
// Filtering and 10-per-page paging happen server-side (GET /api/master/booking-list).
const MBL_API = window.API_ORIGIN + '/api/master/booking-list';
const MBL_STATE = { page: 1, from: '', to: '' };
const MBL_STATUSES = [
  { value: 'REQUESTED', label: 'Requested' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'CLEARED_OUTBOUND', label: 'Cleared Outbound' },
];
let MBL_SHIPPERS = [];
// Set by mblOpenPreset (Beranda "Lihat" links) and consumed by the next render: the statuses
// to tick, and the Periode range to start with (none = blank).
let MBL_PRESET = null;
let MBL_LOAD_SEQ = 0;

function mblEsc(v) {
  return pcEscapeHtml(v == null ? '' : v);
}

function mblCell(v) {
  return v ? mblEsc(v) : '<span class="bo-empty-cell">-</span>';
}

function mblFilterHtml() {
  return `
    <div class="bo-card">
      <div class="bo-section-title">Filter</div>
      <div class="ci-grid bo-filter-inline bo-filter-inline-3">
        ${boFilterFieldHtml('Shipper', `<select id="mblShipper" multiple data-noun="Shipper" data-search-placeholder="Cari shipper...">${MBL_SHIPPERS.map(s => `<option value="${s.id}" selected>${mblEsc(s.name)}</option>`).join('')}</select>`)}
        ${boFilterFieldHtml('Status', `<select id="mblStatus" multiple data-noun="Status">${MBL_STATUSES.map(s => `<option value="${s.value}"${!MBL_PRESET || MBL_PRESET.statuses.includes(s.value) ? ' selected' : ''}>${s.label}</option>`).join('')}</select>`)}
        ${boFilterFieldHtml('Periode (ETA~ETD)', boFilterDateRangeHtml('mblFrom', 'mblTo', MBL_STATE.from ? pcFormatDate(MBL_STATE.from) : '', MBL_STATE.to ? pcFormatDate(MBL_STATE.to) : ''))}
        <div class="bo-filter-actions">
          <button class="btn btn-outline btn-icon" onclick="mblReset()">Reset</button>
          <button class="btn btn-export btn-icon" onclick="mblExport()">Export</button>
          <button class="btn btn-simpan btn-icon" onclick="mblSearch()">Cari</button>
        </div>
      </div>
    </div>
    <div id="mblResult"></div>
  `;
}

function mblRowHtml(row, index, offset) {
  const destination = row.destinationNation || row.destinationPort
    ? mblEsc(`${row.destinationNation || ''}-${row.destinationPort || ''}`)
    : '<span class="bo-empty-cell">-</span>';
  const layCan = row.layCanFrom || row.layCanTo
    ? mblEsc(`${row.layCanFrom || ''}-${row.layCanTo || ''}`)
    : '<span class="bo-empty-cell">-</span>';
  const bookArg = mblEsc(row.bookNumber).replace(/'/g, "\\'");
  return `
    <tr>
      <td>${offset + index + 1}</td>
      <td>${mblEsc(row.customerName)}</td>
      <td>${boStatusPill(row.status)}</td>
      <td>${mblEsc(row.bookNumber)}</td>
      <td>${mblCell(row.shippingType)}</td>
      <td>${mblCell(row.buyer)}</td>
      <td>${mblCell(row.vessel)}</td>
      <td>${mblCell(row.vesselType)}</td>
      <td>${destination}</td>
      <td style="white-space:nowrap;">${mblEsc(row.eta)}${row.etd ? `~${mblEsc(row.etd)}` : ''}</td>
      <td style="white-space:nowrap;">${layCan}</td>
      <td>${mblCell(row.agent)}</td>
      <td>${mblCell(row.surveyor)}</td>
      <td class="doc-actions">
        <button class="doc-btn doc-btn-download" title="Lihat Detail" onclick="masterOpenBooking(${row.customerId}, '${bookArg}', 'master-booking-list')">${BO_EYE_ICON}</button>
      </td>
    </tr>
  `;
}

function mblPagerHtml(data) {
  const { page, totalPages, total } = data;
  if (!totalPages) return '';
  const windowSize = 5;
  let start = Math.max(1, page - Math.floor(windowSize / 2));
  const end = Math.min(totalPages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const numbers = [];
  for (let p = start; p <= end; p++) {
    numbers.push(`<button class="${p === page ? 'active' : ''}" onclick="mblGoToPage(${p})">${p}</button>`);
  }
  return `
    <div class="bo-pagination">
      <div class="bo-pagination-left">Total ${total} entri, halaman ${page} dari ${totalPages}</div>
      <div class="bo-pagination-nav">
        <button ${page === 1 ? 'disabled' : ''} onclick="mblGoToPage(1)">«</button>
        <button ${page === 1 ? 'disabled' : ''} onclick="mblGoToPage(${page - 1})">‹</button>
        ${numbers.join('')}
        <button ${page === totalPages ? 'disabled' : ''} onclick="mblGoToPage(${page + 1})">›</button>
        <button ${page === totalPages ? 'disabled' : ''} onclick="mblGoToPage(${totalPages})">»</button>
      </div>
    </div>
  `;
}

function mblResultHtml(data) {
  const offset = (data.page - 1) * data.pageSize;
  const body = data.rows.length
    ? data.rows.map((r, i) => mblRowHtml(r, i, offset)).join('')
    : `<tr><td colspan="14" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`;
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead>
          <tr>
            <th>#</th><th>Shipper</th><th>Status</th><th>Nomor Booking</th><th>Jenis Pengiriman</th><th>Buyer</th><th>Kapal</th>
            <th>Jenis Kapal</th><th>Destination</th><th>ETA~ETD</th><th>Lay Can</th><th>Agent</th><th>Surveyor</th><th>Aksi</th>
          </tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
      ${mblPagerHtml(data)}
    </div>
  `;
}

// Shippers ticked in the multi-select, or null when all are (so newly added Shippers aren't
// silently excluded by a stale id list).
function mblSelectedShipperIds() {
  const select = document.getElementById('mblShipper');
  if (!select) return null;
  const ids = Array.from(select.selectedOptions).map(o => o.value);
  return ids.length === select.options.length ? null : ids;
}

// Statuses ticked in the multi-select, or null when all are (so orders in other statuses,
// e.g. Rejected or PEB Submitted, still show under the default view).
function mblSelectedStatuses() {
  const select = document.getElementById('mblStatus');
  if (!select) return null;
  const values = Array.from(select.selectedOptions).map(o => o.value);
  return values.length === select.options.length ? null : values;
}

// Query string for the current filters, or null when a multi-select has nothing ticked (no rows).
function mblFilterParams() {
  const ids = mblSelectedShipperIds();
  const statuses = mblSelectedStatuses();
  if ((ids && ids.length === 0) || (statuses && statuses.length === 0)) return null;

  const params = new URLSearchParams();
  if (ids) params.set('customerIds', ids.join(','));
  if (statuses) params.set('statuses', statuses.join(','));
  if (MBL_STATE.from) params.set('from', MBL_STATE.from);
  if (MBL_STATE.to) params.set('to', MBL_STATE.to);
  return params;
}

async function mblLoad() {
  const resultEl = document.getElementById('mblResult');
  if (!resultEl) return;

  const params = mblFilterParams();
  if (!params) {
    resultEl.innerHTML = mblResultHtml({ rows: [], total: 0, page: 1, pageSize: 10, totalPages: 0 });
    return;
  }
  params.set('page', MBL_STATE.page);

  const seq = ++MBL_LOAD_SEQ;
  try {
    const res = await apiFetch(`${MBL_API}?${params}`);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    if (seq !== MBL_LOAD_SEQ) return;
    MBL_STATE.page = data.page;
    resultEl.innerHTML = mblResultHtml(data);
  } catch (err) {
    if (err.message === 'unauthorized' || seq !== MBL_LOAD_SEQ) return;
    resultEl.innerHTML = `<div class="placeholder-box">Gagal memuat: ${mblEsc(err.message)}</div>`;
  }
}

// Downloads every row matching the current filters (all pages) as CSV.
async function mblExport() {
  const params = mblFilterParams();
  if (!params) {
    alert('Tidak ada data untuk diekspor.');
    return;
  }
  params.set('all', '1');
  try {
    const res = await apiFetch(`${MBL_API}?${params}`);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const { rows } = await res.json();
    if (!rows.length) {
      alert('Tidak ada data untuk diekspor.');
      return;
    }
    const headers = ['Shipper', 'Status', 'Nomor Booking', 'Jenis Pengiriman', 'Buyer', 'Kapal', 'Jenis Kapal', 'Destination', 'ETA~ETD', 'Lay Can', 'Agent', 'Surveyor'];
    const body = rows.map(r => [
      r.customerName,
      r.status,
      r.bookNumber,
      r.shippingType,
      r.buyer,
      r.vessel,
      r.vesselType,
      (r.destinationNation || r.destinationPort) ? `${r.destinationNation || ''}-${r.destinationPort || ''}` : '',
      `${r.eta || ''}${r.etd ? `~${r.etd}` : ''}`,
      (r.layCanFrom || r.layCanTo) ? `${r.layCanFrom || ''}-${r.layCanTo || ''}` : '',
      r.agent,
      r.surveyor,
    ]);
    const csv = [headers, ...body].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const shipperIds = mblSelectedShipperIds();
    const shipperName = shipperIds && shipperIds.length === 1 ? (MBL_SHIPPERS.find(s => String(s.id) === String(shipperIds[0])) || {}).name : '';
    const period = MBL_STATE.from || MBL_STATE.to ? `Periode ${MBL_STATE.from || '...'} sd ${MBL_STATE.to || '...'}` : '';
    a.download = pdpFileName('Daftar Booking', shipperName, period, pdpTodayStamp()) + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert(`Gagal mengekspor: ${err.message}`);
  }
}

function mblGoToPage(page) {
  MBL_STATE.page = page;
  mblLoad();
}

// Reads a filter date box: '' when blank, an ISO day when valid, null (after telling the user) when not.
function mblReadDate(id, label) {
  const raw = document.getElementById(id).value.trim();
  if (!raw) return '';
  const iso = pcParseDate(raw);
  if (!iso) {
    alert(`${label} tidak valid. Gunakan format dd-MM-yyyy.`);
    return null;
  }
  return iso;
}

function mblSearch() {
  const from = mblReadDate('mblFrom', 'Tanggal Mulai');
  if (from === null) return;
  const to = mblReadDate('mblTo', 'Tanggal Selesai');
  if (to === null) return;
  if (from && to && from > to) {
    alert('Tanggal Selesai tidak boleh sebelum Tanggal Mulai.');
    return;
  }
  MBL_STATE.from = from;
  MBL_STATE.to = to;
  MBL_STATE.page = 1;
  mblLoad();
}

// Back to the default view: all Shippers, all statuses, all time.
function mblReset() {
  ['mblShipper', 'mblStatus'].forEach(id => {
    const select = document.getElementById(id);
    Array.from(select.options).forEach(o => { o.selected = true; });
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  document.getElementById('mblFrom').value = '';
  document.getElementById('mblTo').value = '';
  MBL_STATE.from = '';
  MBL_STATE.to = '';
  MBL_STATE.page = 1;
  mblLoad();
}

// Beranda "Lihat" links: open Daftar Booking with only `statuses` ticked, and Periode set to
// `range` ({ from, to } ISO days, '' = open-ended). The live-queue cards pass null: no period.
function mblOpenPreset(statuses, range) {
  MBL_PRESET = { statuses, range };
  renderMasterBookingList(document.getElementById('content'));
}

async function renderMasterBookingList(contentEl) {
  const preset = MBL_PRESET;
  MBL_PRESET = null;
  masterSetActiveNav('master-booking-list');
  const head = `
    <div class="page-head">
      <h1>Daftar Booking</h1>
      <div class="breadcrumb">Master <span class="current">/ Daftar Booking</span></div>
    </div>
  `;
  contentEl.innerHTML = `${head}<div class="placeholder-box">Memuat…</div>`;
  try {
    if (!MASTER_CUSTOMERS_CACHE.length) {
      const res = await apiFetch(MASTER_API_BASE + '/customers');
      if (!res.ok) throw new Error(`API ${res.status}`);
      MASTER_CUSTOMERS_CACHE = await res.json();
    }
    MBL_SHIPPERS = MASTER_CUSTOMERS_CACHE;
    MBL_STATE.page = 1;
    const month = preset && preset.range ? preset.range : { from: '', to: '' };
    MBL_STATE.from = month.from;
    MBL_STATE.to = month.to;
    MBL_PRESET = preset;
    contentEl.innerHTML = head + mblFilterHtml();
    MBL_PRESET = null;
    await mblLoad();
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `${head}<div class="placeholder-box">Gagal memuat: ${mblEsc(err.message)}</div>`;
  }
}
