const TONGKANG_API = '/api/booking-order/master-list';
let TONGKANG_DATA = [];

function tongkangParseDate(v) {
  const m = /^(\d{2})-(\d{2})-(\d{4})/.exec(v || '');
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

function tongkangBargeCount(row) {
  return (row.review && Array.isArray(row.review.barges)) ? row.review.barges.length : 0;
}

function tongkangFilterFormHtml() {
  const companies = [...new Set(TONGKANG_DATA.map(r => r.customerName))].sort();
  return `
    <div class="bo-card">
      <div class="bo-section-title">Filter</div>
      <div class="ci-grid" style="margin-bottom:24px;">
        ${boFilterFieldHtml('Nomor Booking / Kapal', `<input type="text" id="tkFilterTerm" placeholder="Cari nomor booking atau kapal">`)}
        ${boFilterFieldHtml('Perusahaan', `<select id="tkFilterCompany"><option value="ALL">Semua</option>${companies.map(c => `<option value="${pcEscapeHtml(c)}">${pcEscapeHtml(c)}</option>`).join('')}</select>`)}
        ${boFilterFieldHtml('Status Order', `
          <select id="tkFilterStatus">
            <option value="ALL">Semua</option>
            <option value="REQUESTED">Requested</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ONPROGRESS">Sedang Berjalan</option>
            <option value="DONE">Selesai</option>
            <option value="CANCEL">Batal</option>
          </select>
        `)}
        ${boFilterFieldHtml('ETA Dari', `<input type="text" id="tkFilterEtaFrom" placeholder="dd-MM-yyyy">`)}
        ${boFilterFieldHtml('ETA Sampai', `<input type="text" id="tkFilterEtaTo" placeholder="dd-MM-yyyy">`)}
      </div>
    </div>
    <div class="bo-toolbar">
      <button class="btn btn-outline btn-icon" onclick="tongkangSearch()">Cari</button>
    </div>
  `;
}

function tongkangRowHtml(row) {
  return `
    <tr>
      <td>${pcEscapeHtml(row.bookNumber)}</td>
      <td>${pcEscapeHtml(row.vessel)}</td>
      <td>${pcEscapeHtml(row.customerName)}</td>
      <td>${pcEscapeHtml(row.eta)}</td>
      <td>${pcEscapeHtml((row.detail && row.detail.etd) || '')}</td>
      <td>${boStatusPill(row.status)}</td>
      <td>${tongkangBargeCount(row)}</td>
      <td class="doc-actions">
        <button class="doc-btn doc-btn-download" title="Lihat Detail" onclick="tongkangOpenDetail('${pcEscapeHtml(row.bookNumber)}', ${row.customerId})">🗐</button>
      </td>
    </tr>
  `;
}

function tongkangTableHtml(rows) {
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead>
          <tr>
            <th>Nomor Booking</th><th>Kapal</th><th>Perusahaan</th><th>ETA</th><th>ETD</th>
            <th>Status</th><th>Trip Tongkang</th><th>Aksi</th>
          </tr>
        </thead>
        <tbody>${rows.length ? rows.map(tongkangRowHtml).join('') : `<tr><td colspan="8" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`}</tbody>
      </table>
    </div>
  `;
}

function tongkangSearch() {
  const term = (document.getElementById('tkFilterTerm').value || '').trim().toLowerCase();
  const company = document.getElementById('tkFilterCompany').value;
  const status = document.getElementById('tkFilterStatus').value;
  const etaFrom = tongkangParseDate(document.getElementById('tkFilterEtaFrom').value);
  const etaTo = tongkangParseDate(document.getElementById('tkFilterEtaTo').value);

  const filtered = TONGKANG_DATA.filter(row => {
    const matchesTerm = !term || row.bookNumber.toLowerCase().includes(term) || (row.vessel || '').toLowerCase().includes(term);
    const matchesCompany = company === 'ALL' || row.customerName === company;
    const matchesStatus = status === 'ALL' || row.status === status;
    const rowEta = tongkangParseDate(row.eta);
    const matchesFrom = !etaFrom || (rowEta && rowEta >= etaFrom);
    const matchesTo = !etaTo || (rowEta && rowEta <= etaTo);
    return matchesTerm && matchesCompany && matchesStatus && matchesFrom && matchesTo;
  });
  document.querySelector('.bo-table-wrap').outerHTML = tongkangTableHtml(filtered);
}

async function renderTongkangList(contentEl) {
  masterSetActiveNav('tongkang');
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Vessels Overview</h1>
      <div class="breadcrumb">Master <span class="current">/ Vessels Overview</span></div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  try {
    const res = await apiFetch(TONGKANG_API);
    if (!res.ok) throw new Error(`API ${res.status}`);
    TONGKANG_DATA = await res.json();
    contentEl.innerHTML = `
      <div class="page-head">
        <h1>Vessels Overview</h1>
        <div class="breadcrumb">Master <span class="current">/ Vessels Overview</span></div>
      </div>
      ${tongkangFilterFormHtml()}
      ${tongkangTableHtml(TONGKANG_DATA)}
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Vessels Overview</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

// Reuses the existing Booking Order detail renderer (renderBookingOrderReview) — same page as the
// customer-facing "Order Tunggal" review screen — instead of building a parallel read-only view.
function tongkangOpenDetail(bookNumber, customerId) {
  const row = TONGKANG_DATA.find(r => r.bookNumber === bookNumber && r.customerId === customerId);
  if (!row) return;

  // book_number is unique only per customer, not globally — isolate BO_DATA to this one row so
  // boFindRow()/boRowDetail()/boRowReview()/borDownloadSi() (used by the reused render) can't
  // collide with another customer's booking order that happens to share the same number.
  BO_DATA = [row];
  MASTER_VIEW_CUSTOMER_ID = row.customerId;

  const d = boRowDetail(row);
  const review = boRowReview(row);
  BOR_STATE.bookNumber = row.bookNumber;
  BOR_STATE.createdAt = d.createdAt;
  BOR_STATE.status = row.status;
  BOR_STATE.data = { ...d };
  BOR_STATE.partner = { ...review.partner };
  BOR_STATE.surveyorPic = { ...review.surveyorPic };
  BOR_STATE.barges = review.barges.map(b => ({ ...b }));
  // See boMasterView's matching line — lets borSendForm3DDecision() refresh back into
  // this entry point instead of always jumping to the Shipping Order tab's view.
  BOR_STATE.masterRefresh = () => tongkangOpenDetail(bookNumber, customerId);

  const contentEl = document.getElementById('content');
  contentEl.innerHTML = `
    <div class="page-head">
      <div class="breadcrumb"><a href="#" onclick="renderTongkangList(document.getElementById('content')); return false;">Vessels Overview</a> <span class="current">/ ${pcEscapeHtml(row.bookNumber)}</span></div>
    </div>
    <div class="master-readonly-banner">Hanya baca — melihat ${pcEscapeHtml(row.customerName)} sebagai Master</div>
    <div id="tongkangDetailContent"></div>
  `;

  const detailEl = document.getElementById('tongkangDetailContent');
  renderBookingOrderReview(detailEl);
  // Everything locked except the Documents "Download" button (viewing an attachment isn't a
  // mutation) and .bor-master-action (Approve/Reject + Percakapan — Master's one write
  // exception, docs/adr/0006...). Scoped to .bor-doc-row rather than matching the onclick
  // text, so it survives a future change to borDownloadSi()'s signature.
  detailEl.querySelectorAll('button, input, textarea, select').forEach(el => {
    if (el.closest('.bor-doc-row') || el.closest('.bor-master-action')) return;
    el.disabled = true;
  });
}
