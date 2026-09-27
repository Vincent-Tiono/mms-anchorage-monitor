const MASTER_API_BASE = window.API_ORIGIN + '/api/master';

function masterSidebarNavHtml() {
  return `
    <div class="nav-item active" data-page="beranda" onclick="masterShowBeranda()">
      <span class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg></span><span class="nav-label"> Beranda</span>
    </div>
    <div class="nav-item" data-page="master-shippers" onclick="masterShowShippers()">
      <span class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span><span class="nav-label"> Shipper</span>
    </div>
    <div class="nav-item" data-page="vessel-calendar" onclick="renderMasterVesselCalendar(document.getElementById('content'))">
      <span class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></span><span class="nav-label"> Kalender Kapal</span>
    </div>
    <div class="nav-item" data-page="master-booking-list" onclick="renderMasterBookingList(document.getElementById('content'))">
      <span class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg></span><span class="nav-label"> Daftar Booking</span>
    </div>

    <div class="nav-item" data-page="discharge-monitoring" onclick="renderDischargeMonitoring(document.getElementById('content'))">
      <span class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span><span class="nav-label"> Discharge Monitoring</span>
    </div>
  `;
}

// Maps each master sidebar data-page key to the render call that shows it,
// used to deep-link a page opened via ?page=<key> (sidebar drag-to-new-tab).
// Wrapped in arrow functions (not bare refs) because master.js loads before
// the scripts defining these renderers - only resolve the names at call time.
const MASTER_PAGE_RENDERERS = {
  'master-chat': (el) => renderMasterChatList(el),
  'beranda': () => masterShowBeranda(),
  'master-shippers': () => masterShowShippers(),
  // Old key for the former Pelanggan page, now the Shipper page.
  'master-dashboard': () => masterShowShippers(),
  // Old keys for the customs-only Beranda and the removed Vessels Overview page.
  'bea-cukai-beranda': () => masterShowBeranda(),
  'tongkang': () => masterShowBeranda(),
  'vessel-calendar': (el) => renderMasterVesselCalendar(el),
  'master-booking-list': (el) => renderMasterBookingList(el),
  'discharge-monitoring': (el) => renderDischargeMonitoring(el),
  // Utilitas hub and its tool pages live in LAINNYA, shared with the Shipper sidebar.
  'utilitas': () => showPage('utilitas', null),
  'weather-nowcast': () => showPage('weather-nowcast', null),
  'weather-forecast': () => showPage('weather-forecast', null),
  'jisdor-kurs': () => showPage('jisdor-kurs', null),
};

function masterSetActiveNav(dataPage) {
  document.querySelectorAll('.nav-item, .subitem').forEach(i => i.classList.toggle('active', i.dataset.page === dataPage));
}

function masterFormatDate(v) {
  if (!v) return 'Belum ada aktivitas';
  const d = new Date(v);
  if (isNaN(d.getTime())) return 'Belum ada aktivitas';
  return d.toLocaleString();
}

const MASTER_KPI_ICONS = {
  vessel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20a2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1"/><path d="M4 18l-1-5h18l-1 5"/><path d="M6 13V7a1 1 0 0 1 1-1h4V3h2v3h1a5 5 0 0 1 5 5v2"/></svg>',
  barge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20a2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1"/><rect x="4" y="9" width="16" height="6" rx="1"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
};

let MASTER_CUSTOMERS_CACHE = [];

function masterCustomerInitial(name) {
  return (name || '?').trim().charAt(0).toUpperCase();
}

function masterCustomerCardHtml(c, index) {
  const safeName = c.name.replace(/'/g, "\\'");
  const urgentDocs = c.pendingDocsCount > 0;
  return `
    <div class="ci-card master-customer-card" style="--master-card-delay:${index * 40}ms" data-master-name="${c.name.toLowerCase()}" onclick="masterDrillInto(${c.id}, '${safeName}')">
      <div class="master-card-head">
        <div class="master-card-avatar">${masterCustomerInitial(c.name)}</div>
        <div class="master-card-heading">
          <h2 class="ci-panel-title">${c.name}</h2>
          <div class="master-kpi-lastactivity">Aktivitas terakhir: ${masterFormatDate(c.lastActivityAt)}</div>
        </div>
        <span class="master-card-arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        </span>
      </div>
      <div class="master-kpi-grid">
        <div class="master-kpi">
          <span class="master-kpi-icon">${MASTER_KPI_ICONS.vessel}</span>
          <div><div class="master-kpi-value">${c.vesselCount}</div><div class="master-kpi-label">Kapal</div></div>
        </div>
        <div class="master-kpi">
          <span class="master-kpi-icon">${MASTER_KPI_ICONS.barge}</span>
          <div><div class="master-kpi-value">${c.bargeCount}</div><div class="master-kpi-label">Tongkang</div></div>
        </div>
        <div class="master-kpi${urgentDocs ? ' master-kpi-alert' : ''}">
          <span class="master-kpi-icon">${MASTER_KPI_ICONS.doc}</span>
          <div><div class="master-kpi-value">${c.pendingDocsCount}</div><div class="master-kpi-label">Dokumen kedaluwarsa ≤30 hari</div></div>
        </div>
      </div>
    </div>
  `;
}

function masterRenderCustomerGrid(customers) {
  const gridEl = document.getElementById('masterCustomerGrid');
  const countEl = document.getElementById('masterCustomerCount');
  if (!gridEl) return;
  gridEl.innerHTML = customers.length
    ? customers.map(masterCustomerCardHtml).join('')
    : '<div class="placeholder-box">Tidak ada shipper yang cocok.</div>';
  if (countEl) countEl.textContent = `${customers.length} shipper`;
}

function masterFilterCustomers(query) {
  const q = query.trim().toLowerCase();
  const filtered = q ? MASTER_CUSTOMERS_CACHE.filter(c => c.name.toLowerCase().includes(q)) : MASTER_CUSTOMERS_CACHE;
  masterRenderCustomerGrid(filtered);
}

// --- Cargo Aktual (GET /api/master/cargo-aktual) ---
// Every booking order's Barge Schedule carries a per-trip Cargo Aktual figure
// (frontend/js/bookingOrder.js borBargeRowHtml), rolled up here per Booking Order
// and per Shipper.

function mcvNum(n) { return Number(n).toLocaleString('id-ID', { maximumFractionDigits: 0 }); }

// review.actualArrivalAt/actualDepartureAt are datetime-local strings ("YYYY-MM-DDTHH:mm").
function mcvDateTime(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(v || '');
  return m ? `${m[3]}-${m[2]}-${m[1]} ${m[4]}` : '-';
}

// Rows drill down read-only: a Booking Order row opens that order, a Shipper row opens that
// Shipper's Shipping Order (Order Tunggal) tab.
function mcvOpenRow(tr) {
  const customerId = Number(tr.dataset.customerId);
  if (tr.dataset.bookNumber) masterOpenBooking(customerId, tr.dataset.bookNumber, 'beranda');
  else masterDrillInto(customerId, tr.dataset.name, 'booking-order');
}

function mcvTableHtml(rows, nameLabel, withDestination) {
  if (!rows.length) return '<div class="placeholder-box">Belum ada data.</div>';
  return `
    <table class="de-table">
      <thead><tr>
        <th class="de-col-no">#</th><th>${nameLabel}</th>${withDestination ? '<th>Vessel</th><th>Destination</th><th>Vessel Arrival Time</th><th>Vessel Departure Time</th><th>Commence Loading to Vessel</th><th>Complete Loading to Vessel</th>' : ''}
        <th class="de-col-num">Cargo Aktual</th>
      </tr></thead>
      <tbody>
        ${rows.map((r, i) => `
          <tr class="mcv-row-link" tabindex="0" role="link"
            data-customer-id="${r.customerId}" data-name="${escapeHtml(r.name)}"${r.bookNumber ? ` data-book-number="${escapeHtml(r.bookNumber)}"` : ''}
            onclick="mcvOpenRow(this)" onkeydown="if (event.key === 'Enter') mcvOpenRow(this)">
            <td class="de-col-no">${i + 1}.</td>
            <td class="de-col-name" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</td>
            ${withDestination ? `<td>${r.vessel ? escapeHtml(r.vessel) : '-'}</td><td>${r.destination ? escapeHtml(r.destination) : '-'}</td><td>${mcvDateTime(r.arrivalAt)}</td><td>${mcvDateTime(r.departureAt)}</td><td>${r.commenceLoadingAt ? escapeHtml(r.commenceLoadingAt) : '-'}</td><td>${r.completeLoadingAt ? escapeHtml(r.completeLoadingAt) : '-'}</td>` : ''}
            <td class="de-col-num">${r.aktual ? mcvNum(r.aktual) : '-'}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

// Change vs. the previous period of the same length (masterBerandaPrevPeriod): up = green,
// down = blue. prev is { aktual, label } or null when there's nothing to compare against
// (All-time mode, or the previous period failed to load).
function mcvChangeStatHtml(current, prev) {
  if (!prev) return '';
  const diff = current - prev.aktual;
  const dir = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
  const arrow = { up: '▲ Naik', down: '▼ Turun', flat: '– Tetap' }[dir];
  const pct = prev.aktual > 0
    ? ` (${diff > 0 ? '+' : diff < 0 ? '-' : ''}${(Math.abs(diff) / prev.aktual * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%)`
    : '';
  return `
    <div class="mcv-stat">
      <div class="mcv-stat-label">Dibanding ${escapeHtml(prev.label)} (${mcvNum(prev.aktual)} MT)</div>
      <div class="mcv-stat-value mcv-change-${dir}">${arrow} ${mcvNum(Math.abs(diff))} <span class="mcv-unit">MT</span><span class="mcv-change-pct">${pct}</span></div>
    </div>`;
}

function mcvSectionHtml(cv, prev) {
  if (!cv) return '';
  const t = cv.total;
  return `
    <div class="bc-rk-kpi-card mcv-card">
      <div class="mcv-head">
        <h2 class="ci-panel-title">Cargo Aktual — ${masterBerandaPeriodLabel()}</h2>
        <span class="master-toolbar-count">${t.trips} trip tongkang</span>
      </div>
      <div class="de-kpi-row" style="margin-top:10px;">
        <div class="mcv-stat"><div class="mcv-stat-label">Total Aktual</div><div class="mcv-stat-value">${mcvNum(t.aktual)} <span class="mcv-unit">MT</span></div></div>
        ${mcvChangeStatHtml(t.aktual, prev)}
      </div>
      <div class="mcv-tables">
        <div>
          <div class="mcv-table-title">Per Booking Order</div>
          ${mcvTableHtml(cv.byOrder, 'Booking Order', true)}
        </div>
        <div>
          <div class="mcv-table-title">Per Shipper</div>
          ${mcvTableHtml(cv.byShipper, 'Shipper')}
        </div>
      </div>
    </div>
  `;
}

const MASTER_MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// The Beranda period picker's state; survives leaving and re-opening the page. Defaults to the
// current month. Month mode: fromMonth/fromYear ~ toMonth/toYear (month is 0-11). Year mode:
// yearFrom ~ yearTo. 'all' has no bounds.
const MASTER_BERANDA_PERIOD = (() => {
  const now = new Date();
  return {
    mode: 'month',
    fromMonth: now.getMonth(), fromYear: now.getFullYear(),
    toMonth: now.getMonth(), toYear: now.getFullYear(),
    yearFrom: now.getFullYear(), yearTo: now.getFullYear(),
  };
})();
let MASTER_BERANDA_SEQ = 0;

function masterIsoDay(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// The picked period as inclusive ISO days ('' = unbounded), or { error } when it runs backwards.
function masterBerandaRange() {
  const p = MASTER_BERANDA_PERIOD;
  if (p.mode === 'all') return { from: '', to: '' };
  if (p.mode === 'year') {
    if (p.yearFrom > p.yearTo) return { error: 'Tahun awal tidak boleh setelah tahun akhir.' };
    return { from: masterIsoDay(p.yearFrom, 0, 1), to: masterIsoDay(p.yearTo, 11, 31) };
  }
  if (p.fromYear * 12 + p.fromMonth > p.toYear * 12 + p.toMonth) return { error: 'Bulan awal tidak boleh setelah bulan akhir.' };
  return {
    from: masterIsoDay(p.fromYear, p.fromMonth, 1),
    to: masterIsoDay(p.toYear, p.toMonth, new Date(p.toYear, p.toMonth + 1, 0).getDate()),
  };
}

function masterBerandaPeriodLabel() {
  const p = MASTER_BERANDA_PERIOD;
  if (p.mode === 'all') return 'Semua Waktu';
  if (p.mode === 'year') return p.yearFrom === p.yearTo ? `${p.yearFrom}` : `${p.yearFrom} – ${p.yearTo}`;
  const from = `${MASTER_MONTHS[p.fromMonth]} ${p.fromYear}`;
  const to = `${MASTER_MONTHS[p.toMonth]} ${p.toYear}`;
  return from === to ? from : `${from} – ${to}`;
}

// The period right before the picked one, same length (month range -> the N months before it,
// year range -> the N years before it). null for All-time, which has nothing before it.
function masterBerandaPrevPeriod() {
  const p = MASTER_BERANDA_PERIOD;
  if (p.mode === 'all' || masterBerandaRange().error) return null;
  if (p.mode === 'year') {
    const n = p.yearTo - p.yearFrom + 1;
    const from = p.yearFrom - n, to = p.yearFrom - 1;
    return { from: masterIsoDay(from, 0, 1), to: masterIsoDay(to, 11, 31), label: from === to ? `${from}` : `${from} – ${to}` };
  }
  const start = p.fromYear * 12 + p.fromMonth;
  const n = p.toYear * 12 + p.toMonth - start + 1;
  const fromIdx = start - n, toIdx = start - 1;
  const at = i => ({ y: Math.floor(i / 12), m: ((i % 12) + 12) % 12 });
  const f = at(fromIdx), t = at(toIdx);
  const fromLabel = `${MASTER_MONTHS[f.m]} ${f.y}`, toLabel = `${MASTER_MONTHS[t.m]} ${t.y}`;
  return {
    from: masterIsoDay(f.y, f.m, 1),
    to: masterIsoDay(t.y, t.m, new Date(t.y, t.m + 1, 0).getDate()),
    label: fromLabel === toLabel ? fromLabel : `${fromLabel} – ${toLabel}`,
  };
}

function masterBerandaQuery() {
  const r = masterBerandaRange();
  const q = new URLSearchParams();
  if (r.from) q.set('from', r.from);
  if (r.to) q.set('to', r.to);
  const str = q.toString();
  return str ? `?${str}` : '';
}

function masterPeriodSelectHtml(id, options, current) {
  return `<select id="${id}" onchange="masterPeriodChanged()">${options.map(o => `<option value="${o.value}"${o.value === current ? ' selected' : ''}>${o.label}</option>`).join('')}</select>`;
}

function masterPeriodControlsHtml() {
  const p = MASTER_BERANDA_PERIOD;
  const thisYear = new Date().getFullYear();
  const years = [];
  for (let y = thisYear - 5; y <= thisYear + 1; y++) years.push({ value: String(y), label: String(y) });
  const months = MASTER_MONTHS.map((m, i) => ({ value: String(i), label: m }));
  const modes = [
    { value: 'month', label: 'Rentang Bulan' },
    { value: 'year', label: 'Rentang Tahun' },
    { value: 'all', label: 'Semua Waktu' },
  ];
  let pickers = '';
  if (p.mode === 'month') {
    pickers = `
      ${masterPeriodSelectHtml('mpFromMonth', months, String(p.fromMonth))}
      ${masterPeriodSelectHtml('mpFromYear', years, String(p.fromYear))}
      <span class="master-period-sep">~</span>
      ${masterPeriodSelectHtml('mpToMonth', months, String(p.toMonth))}
      ${masterPeriodSelectHtml('mpToYear', years, String(p.toYear))}`;
  } else if (p.mode === 'year') {
    pickers = `
      ${masterPeriodSelectHtml('mpYearFrom', years, String(p.yearFrom))}
      <span class="master-period-sep">~</span>
      ${masterPeriodSelectHtml('mpYearTo', years, String(p.yearTo))}`;
  }
  return `${masterPeriodSelectHtml('mpMode', modes, p.mode)}${pickers}<span class="master-period-error" id="masterPeriodError"></span>`;
}

// Reads the period selects back into MASTER_BERANDA_PERIOD, then reloads the sections that
// follow the period (the mode select swaps which pickers exist, so it re-renders them).
function masterPeriodChanged() {
  const p = MASTER_BERANDA_PERIOD;
  const val = id => { const el = document.getElementById(id); return el ? Number(el.value) : null; };
  const mode = document.getElementById('mpMode').value;
  const modeChanged = mode !== p.mode;
  p.mode = mode;
  if (p.mode === 'month' && !modeChanged) {
    p.fromMonth = val('mpFromMonth'); p.fromYear = val('mpFromYear');
    p.toMonth = val('mpToMonth'); p.toYear = val('mpToYear');
  } else if (p.mode === 'year' && !modeChanged) {
    p.yearFrom = val('mpYearFrom'); p.yearTo = val('mpYearTo');
  }
  if (modeChanged) document.getElementById('masterPeriod').innerHTML = masterPeriodControlsHtml();
  const range = masterBerandaRange();
  const errEl = document.getElementById('masterPeriodError');
  if (errEl) errEl.textContent = range.error || '';
  if (!range.error) masterLoadPeriodSections();
}

function masterLoadPeriodSections() {
  const seq = ++MASTER_BERANDA_SEQ;
  masterLoadCargoAktual(document.getElementById('masterBerandaCargo'), seq);
  bcLoadBerandaSection(document.getElementById('masterBerandaCustoms'), seq);
}

// Master's landing page: the fleet-wide Cargo Aktual and the Pengawasan Pabean
// section, each loading and failing on its own (CONTEXT.md "Beranda").
// Cargo variance and the Pengawasan Pabean cards/lists follow the period picker beside the title.
function masterShowBeranda() {
  MASTER_VIEW_CUSTOMER_ID = null;
  masterSetActiveNav('beranda');
  const contentEl = document.getElementById('content');
  contentEl.innerHTML = `
    <div class="page-head">
      <div class="master-period-head">
        <h1>Beranda</h1>
        <div class="master-period" id="masterPeriod">${masterPeriodControlsHtml()}</div>
      </div>
      <div class="breadcrumb">Master <span class="current">/ Beranda</span></div>
    </div>
    <div id="masterBerandaCargo"></div>
    <h2 class="master-section-title">Pengawasan Pabean</h2>
    <div id="masterBerandaCustoms"></div>
  `;
  masterLoadPeriodSections();
}

// The Shipper list, from which Master drills into one Shipper's workspace (masterDrillInto).
function masterShowShippers() {
  MASTER_VIEW_CUSTOMER_ID = null;
  masterSetActiveNav('master-shippers');
  const contentEl = document.getElementById('content');
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Shipper</h1>
      <div class="breadcrumb">Master <span class="current">/ Shipper</span></div>
    </div>
    <div id="masterShipperList"></div>
  `;
  masterLoadCustomers(document.getElementById('masterShipperList'));
}

async function masterLoadCargoAktual(sectionEl, seq) {
  sectionEl.innerHTML = '<div class="placeholder-box">Memuat…</div>';
  try {
    const prevPeriod = masterBerandaPrevPeriod();
    // The comparison is best-effort: if the previous period fails to load the card just omits it.
    const prevPromise = prevPeriod
      ? apiFetch(`${MASTER_API_BASE}/cargo-aktual?from=${prevPeriod.from}&to=${prevPeriod.to}`)
          .then(r => (r.ok ? r.json() : null)).catch(() => null)
      : Promise.resolve(null);
    const res = await apiFetch(MASTER_API_BASE + '/cargo-aktual' + masterBerandaQuery());
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    const prevData = await prevPromise;
    if (seq !== MASTER_BERANDA_SEQ) return;
    sectionEl.innerHTML = mcvSectionHtml(data, prevData ? { aktual: prevData.total.aktual, label: prevPeriod.label } : null);
  } catch (err) {
    if (err.message === 'unauthorized' || seq !== MASTER_BERANDA_SEQ) return;
    sectionEl.innerHTML = `<div class="placeholder-box">Gagal memuat Cargo Aktual: ${err.message}</div>`;
  }
}

async function masterLoadCustomers(sectionEl) {
  sectionEl.innerHTML = '<div class="placeholder-box">Memuat…</div>';
  try {
    const res = await apiFetch(MASTER_API_BASE + '/customers');
    if (!res.ok) throw new Error(`API ${res.status}`);
    const customers = await res.json();
    MASTER_CUSTOMERS_CACHE = customers;
    sectionEl.innerHTML = `
      <div class="master-toolbar">
        <div class="master-toolbar-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" placeholder="Cari shipper…" oninput="masterFilterCustomers(this.value)" />
        </div>
        <div class="master-toolbar-count" id="masterCustomerCount">${customers.length} shipper</div>
      </div>
      <div class="master-customer-grid" id="masterCustomerGrid"></div>
    `;
    masterRenderCustomerGrid(customers);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    sectionEl.innerHTML = `<div class="placeholder-box">Gagal memuat shipper: ${err.message}</div>`;
  }
}

// Master clicks a "submitted" notification -> jump straight to that Shipper's
// Booking Order review (boMasterView), where Approve/Reject actually lives.
function masterOpenNotifBooking(customerId, bookNumber) {
  document.getElementById('notifPanel')?.classList.remove('open');
  return masterOpenBooking(customerId, bookNumber, 'beranda');
}

// `navKey` is the sidebar item to keep highlighted (the page the click came from).
async function masterOpenBooking(customerId, bookNumber, navKey) {
  if (!customerId || !bookNumber) return;
  MASTER_VIEW_CUSTOMER_ID = customerId;
  masterSetActiveNav(navKey);
  if (!MASTER_CUSTOMERS_CACHE.length) {
    try {
      const res = await apiFetch(MASTER_API_BASE + '/customers');
      if (res.ok) MASTER_CUSTOMERS_CACHE = await res.json();
    } catch (err) { /* boMasterView falls back to a blank customer name */ }
  }
  await renderBookingSingleOrder(document.getElementById('content'));
  if (boFindRow(bookNumber)) boMasterView(bookNumber);
}

const MASTER_SECTIONS = [
  { key: 'general-information', label: 'Informasi Perusahaan', render: renderCompanyInformation },
  { key: 'document', label: 'Dokumen', render: renderDocuments },
  { key: 'booking-order', label: 'Shipping Order', render: renderBookingSingleOrder },
];

function masterDrillInto(customerId, customerName, sectionKey) {
  MASTER_VIEW_CUSTOMER_ID = customerId;
  const section = MASTER_SECTIONS.find(s => s.key === sectionKey) || MASTER_SECTIONS[0];

  const tabsHtml = MASTER_SECTIONS.map(s => `
    <button class="btn ${s.key === section.key ? 'btn-simpan' : 'btn-outline'}" style="margin-right:8px;"
      onclick="masterDrillInto(${customerId}, '${customerName.replace(/'/g, "\\'")}', '${s.key}')">${s.label}</button>
  `).join('');

  document.getElementById('content').innerHTML = `
    <div class="page-head">
      <div class="breadcrumb"><a href="#" onclick="masterShowShippers(); return false;">Shipper</a> <span class="current">/ ${customerName}</span></div>
    </div>
    <div class="master-readonly-banner">Hanya baca — melihat ${customerName} sebagai Master</div>
    <div style="margin-bottom:16px;">${tabsHtml}</div>
    <div id="masterSectionContent"></div>
  `;

  const sectionEl = document.getElementById('masterSectionContent');
  Promise.resolve(section.render(sectionEl)).then(() => {
    sectionEl.querySelectorAll('button, input, textarea, select').forEach(el => {
      if (el.classList.contains('bo-master-view-btn') || el.classList.contains('master-safe')) return;
      el.disabled = true;
    });
  });
}
