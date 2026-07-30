const BO_MOCK_DATA = [
  {
    status: 'ONPROGRESS',
    shippingType: 'INTERNATIONAL',
    vessel: 'SAMATAN',
    vesselType: 'Gearless',
    pbm: 'PT.WAHYU LANGGENG',
    bookNumber: 'BK-202607-02000667',
    eta: '30-07-2026',
    cargoLoadingPlan: '65025.00',
    finalCargo: '0.000',
    completedLoading: '',
    joinCargo: false,
    joinCargoCode: '',
  },
];

function boStatusPill(status) {
  const map = {
    ONPROGRESS: 'status-onprogress',
    DONE: 'status-done',
    CANCEL: 'status-cancel',
  };
  const cls = map[status] || 'status-pending';
  return `<span class="status-pill ${cls}">${status}</span>`;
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
      <div class="bo-section-title">Order Info</div>
      <div class="ci-grid" style="margin-bottom:24px;">
        ${boFilterFieldHtml('Booking Number', `<input type="text" id="boFilterBookingNumber" placeholder="Cari nomor booking">`)}
        ${boFilterFieldHtml('Tanggal Booking', `<input type="text" id="boFilterDate" placeholder="dd-MM-yyyy - dd-MM-yyyy">`)}
        ${boFilterFieldHtml('Status Order', `
          <select id="boFilterStatus">
            <option value="ALL">ALL</option>
            <option value="ONPROGRESS">Onprogress</option>
            <option value="DONE">Done</option>
            <option value="CANCEL">Cancel</option>
          </select>
        `)}
      </div>
      <div class="bo-section-title">Vessel &amp; Party</div>
      <div class="ci-grid" style="margin-bottom:24px;">
        ${boFilterFieldHtml('Vessel', `<select id="boFilterVessel"><option value="">Pilih Kapal</option></select>`)}
        ${boFilterFieldHtml('Vessel Type', `<select id="boFilterVesselType"><option value="ALL">ALL</option></select>`)}
        ${boFilterFieldHtml('Surveyor', `<select id="boFilterSurveyor"><option value="">Pilih Client</option></select>`)}
        ${boFilterFieldHtml('Unit FC', `<select id="boFilterUnitFc"><option value="">Pilih Unit</option></select>`)}
      </div>
      <div class="bo-section-title">Handling</div>
      <div class="ci-grid">
        ${boFilterFieldHtml('Mooring', `<select id="boFilterMooring"><option value="">Pilih Client</option></select>`)}
        ${boFilterFieldHtml('Fender', `<select id="boFilterFender"><option value="">Pilih Client</option></select>`)}
      </div>
    </div>
    <div class="bo-toolbar">
      <button class="btn btn-outline btn-icon" onclick="boSearch()">Cari</button>
      <button class="btn btn-export btn-icon" onclick="boExport()">Export</button>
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
      <td>${row.eta}</td>
      <td>${row.cargoLoadingPlan}</td>
      <td>${row.finalCargo}</td>
      <td>${row.completedLoading || '<span class="bo-empty-cell">-</span>'}</td>
      <td>${boYesNoPill(row.joinCargo)}</td>
      <td>${row.joinCargoCode || '<span class="bo-empty-cell">-</span>'}</td>
      <td class="doc-actions">
        <button class="doc-btn doc-btn-upload" title="Edit" onclick="boEdit('${row.bookNumber}')">✎</button>
      </td>
    </tr>
  `;
}

function boTableHtml(rows) {
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead>
          <tr>
            <th>#</th><th>Status</th><th>Shipping Type</th><th>Vessel</th><th>Vessel Type</th>
            <th>PBM</th><th>Book Number</th><th>ETA</th><th>Cargo Loading Plan</th>
            <th>Final Cargo</th><th>Completed Loading</th><th>Join Cargo</th><th>Join Cargo Code</th><th>Aksi</th>
          </tr>
        </thead>
        <tbody>${rows.length ? rows.map(boRowHtml).join('') : `<tr><td colspan="14" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`}</tbody>
      </table>
    </div>
  `;
}

function renderBookingSingleOrder(contentEl) {
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Single Order</h1>
      <div class="breadcrumb">Booking Order / Regular <span class="current">/ Single Order</span></div>
    </div>
    ${boFilterFormHtml()}
    ${boTableHtml(BO_MOCK_DATA)}
  `;
}

function boSearch() {
  const term = (document.getElementById('boFilterBookingNumber').value || '').trim().toLowerCase();
  const status = document.getElementById('boFilterStatus').value;
  const filtered = BO_MOCK_DATA.filter(row => {
    const matchesTerm = !term || row.bookNumber.toLowerCase().includes(term);
    const matchesStatus = status === 'ALL' || row.status === status;
    return matchesTerm && matchesStatus;
  });
  document.querySelector('.bo-table-wrap').outerHTML = boTableHtml(filtered);
}

function boExport() {
  const headers = ['Status', 'Shipping Type', 'Vessel', 'Vessel Type', 'PBM', 'Book Number', 'ETA', 'Cargo Loading Plan', 'Final Cargo', 'Completed Loading', 'Join Cargo', 'Join Cargo Code'];
  const rows = BO_MOCK_DATA.map(r => [r.status, r.shippingType, r.vessel, r.vesselType, r.pbm, r.bookNumber, r.eta, r.cargoLoadingPlan, r.finalCargo, r.completedLoading, r.joinCargo ? 'Ya' : 'Tidak', r.joinCargoCode]);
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
  alert('Tambah Booking Order — form coming soon.');
}

function boEdit(bookNumber) {
  alert('Edit Booking Order ' + bookNumber + ' — coming soon.');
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
        ${boFilterFieldHtml('Vessel', `<select id="jcFilterVessel"><option value="">Pilih Kapal</option></select>`)}
        ${boFilterFieldHtml('Status Order', `
          <select id="jcFilterStatus">
            <option value="ALL">ALL</option>
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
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
          <thead><tr><th>Book Number</th><th>PBM</th><th>Cargo</th></tr></thead>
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
        Show
        <select onchange="jcChangePageSize(this.value)">
          ${[10, 25, 50].map(n => `<option value="${n}" ${n === jcPageSize ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
        entries (Showing ${start} to ${end} of ${total} entries)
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
            <th>Kode Join Cargo</th><th>Vessel</th><th>Vessel Type</th><th>Shipping Type</th>
            <th>PBM</th><th>FC</th><th>Stowage Plan</th><th>Total Joined Cargo</th>
            <th>Available Cargo</th><th>Status</th><th>Action</th>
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
      <h1>Join Cargo List</h1>
      <div class="breadcrumb">Booking Order / Regular <span class="current">/ Join Cargo</span></div>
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
  alert('Inisiasi Join Cargo — form coming soon.');
}
