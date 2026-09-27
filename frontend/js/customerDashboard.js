// Shipper Dasbor: Booking Order counts per status + Cargo Aktual for one Periode
// (month, year, or all time). Aggregation lives in backend/routes/customerDashboard.js;
// see CONTEXT.md "Cargo Aktual" and "Periode" for the counting rules.
const CD_API_BASE = window.API_ORIGIN + '/api/dashboard';
const CD_MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const CD_STATUSES = [
  { key: 'EDITING', label: 'EDITING', cls: 'cd-dot-draft' },
  { key: 'REQUESTED', label: 'REQUESTED', cls: 'cd-dot-requested' },
  { key: 'APPROVED', label: 'APPROVED', cls: 'cd-dot-approved' },
  { key: 'PEB_SUBMITTED', label: 'PEB SUBMITTED', cls: 'cd-dot-peb' },
  { key: 'CLEARED_OUTBOUND', label: 'CLEARED OUTBOUND', cls: 'cd-dot-cleared' },
  { key: 'REJECTED', label: 'REJECTED', cls: 'cd-dot-rejected' },
  { key: 'CANCELED', label: 'CANCELED', cls: 'cd-dot-canceled' },
];
let CD_STATE = { year: null, month: null, all: false };

function cdNum(v) {
  return Number(v || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

function cdPeriodLabel() {
  if (CD_STATE.all) return 'Semua waktu';
  return `${CD_MONTHS[CD_STATE.month - 1]} ${CD_STATE.year}`;
}

function cdQuery() {
  return CD_STATE.all ? '' : `?year=${CD_STATE.year}&month=${CD_STATE.month}`;
}

function cdFilterHtml(years) {
  const monthOpts = CD_MONTHS.map((m, i) =>
    `<option value="${i + 1}" ${!CD_STATE.all && CD_STATE.month === i + 1 ? 'selected' : ''}>${m}</option>`
  ).join('');
  const yearOpts = years.map(y => `<option value="${y}" ${CD_STATE.year === y ? 'selected' : ''}>${y}</option>`).join('');
  return `
    <div class="cd-filters">
      <select id="cdMonth" data-search-placeholder="Cari bulan..." onchange="cdOnFilterChange()">
        ${monthOpts}
        <option value="all" ${CD_STATE.all ? 'selected' : ''}>Semua waktu</option>
      </select>
      <select id="cdYear" onchange="cdOnFilterChange()" ${CD_STATE.all ? 'disabled' : ''}>${yearOpts}</select>
    </div>
  `;
}

function cdStatusHtml(data) {
  const tiles = CD_STATUSES.map(s => `
    <button type="button" class="cd-tile" onclick="cdOpenOrders()" title="Buka Order Tunggal">
      <span class="cd-tile-label"><span class="cd-dot ${s.cls}"></span>${s.label}</span>
      <span class="cd-tile-value">${data.statusCounts[s.key] || 0}</span>
    </button>
  `).join('');
  return `
    <section class="cd-section">
      <div class="cd-section-head">
        <h2>Kapal / Pesanan per Status</h2>
        <span class="cd-muted">${data.totalOrders} pesanan</span>
      </div>
      <div class="cd-tiles">${tiles}</div>
    </section>
  `;
}

function cdOrderRowHtml(o, max) {
  const width = max ? Math.max(2, (o.aktual / max) * 100) : 0;
  const tip = `${o.vessel} · ${o.bookNumber}\nAktual ${cdNum(o.aktual)} MT · ${o.trips} trip`;
  return `
    <button type="button" class="cd-row" onclick="cdOpenReview('${pcEscapeHtml(o.bookNumber)}')" title="${pcEscapeHtml(tip)}">
      <span class="cd-row-name">
        <span class="cd-row-vessel">${pcEscapeHtml(o.vessel)}</span>
        <span class="cd-muted">${pcEscapeHtml(o.bookNumber)}</span>
      </span>
      <span class="cd-row-track"><span class="cd-bar" style="width:${width}%"></span></span>
      <span class="cd-row-diff">${cdNum(o.aktual)} MT</span>
    </button>
  `;
}

function cdCargoHtml(data) {
  const c = data.cargo;
  if (!c.loadedTrips) {
    return `
      <section class="cd-section">
        <div class="cd-section-head"><h2>Cargo Aktual</h2></div>
        <div class="cd-empty">
          <div>Belum ada data muatan untuk periode ini.</div>
          <button type="button" class="cd-btn" onclick="cdOpenOrders()">Buat Pesanan</button>
        </div>
      </section>
    `;
  }
  const max = Math.max(...data.topOrders.map(o => o.aktual), 0);
  return `
    <section class="cd-section">
      <div class="cd-section-head">
        <h2>Cargo Aktual</h2>
        <span class="cd-muted">${c.loadedTrips} trip dimuat</span>
      </div>
      <div class="cd-stats">
        <div class="cd-stat"><span class="cd-stat-label">Cargo Aktual</span><span class="cd-stat-value">${cdNum(c.aktual)} <small>MT</small></span></div>
      </div>
      <div class="cd-list-head">
        <span>Cargo Aktual per kapal</span>
      </div>
      <div class="cd-list">${data.topOrders.map(o => cdOrderRowHtml(o, max)).join('')}</div>
    </section>
  `;
}

async function renderCustomerDashboard(contentEl) {
  const now = new Date();
  CD_STATE = { year: now.getFullYear(), month: now.getMonth() + 1, all: false };
  contentEl.innerHTML = `
    <div class="page-head cd-head">
      <div>
        <h1>Dasbor</h1>
        <div class="cd-greeting">Halo, ${pcEscapeHtml(currentUser?.name || currentUser?.email || '')}</div>
      </div>
      <div id="cdFilterSlot"></div>
    </div>
    <div id="cdBody"><div class="placeholder-box">Memuat…</div></div>
  `;
  await cdLoad(true);
}

async function cdLoad(withFilters) {
  const body = document.getElementById('cdBody');
  if (!body) return;
  try {
    const res = await apiFetch(scopedUrl(CD_API_BASE + cdQuery()));
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    if (withFilters) document.getElementById('cdFilterSlot').innerHTML = cdFilterHtml(data.years);
    body.innerHTML = `
      <div class="cd-period">${cdPeriodLabel()}</div>
      ${cdStatusHtml(data)}
      ${cdCargoHtml(data)}
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    body.innerHTML = `<div class="placeholder-box">Gagal memuat: ${pcEscapeHtml(err.message)}</div>`;
  }
}

function cdOnFilterChange() {
  const monthVal = document.getElementById('cdMonth').value;
  const yearEl = document.getElementById('cdYear');
  CD_STATE.all = monthVal === 'all';
  if (!CD_STATE.all) CD_STATE.month = Number(monthVal);
  CD_STATE.year = Number(yearEl.value);
  yearEl.disabled = CD_STATE.all;
  cdLoad(false);
}

function cdOrderTunggalNav() {
  return document.querySelector('.subitem[data-page="booking-single-order"]');
}

function cdOpenOrders() {
  showPage('booking-single-order', cdOrderTunggalNav());
}

// Review needs BO_DATA populated (boEditReview looks the row up there), so load the
// Shipper's Booking Order list first, then jump straight into that order's Review.
async function cdOpenReview(bookNumber) {
  document.querySelectorAll('.nav-item, .subitem').forEach(i => i.classList.remove('active'));
  cdOrderTunggalNav()?.classList.add('active');
  try {
    const res = await apiFetch(scopedUrl(BO_API_BASE));
    if (!res.ok) throw new Error(`API ${res.status}`);
    BO_DATA = await res.json();
    BO_FILTERED = BO_DATA;
    boEditReview(bookNumber);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    cdOpenOrders();
  }
}
