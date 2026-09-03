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
      <div class="bo-section-title">Informasi Order</div>
      <div class="ci-grid" style="margin-bottom:24px;">
        ${boFilterFieldHtml('Nomor Booking', `<input type="text" id="boFilterBookingNumber" placeholder="Cari nomor booking">`)}
        ${boFilterFieldHtml('Tanggal Booking', `<input type="text" id="boFilterDate" placeholder="dd-MM-yyyy - dd-MM-yyyy">`)}
        ${boFilterFieldHtml('Status Order', `
          <select id="boFilterStatus">
            <option value="ALL">Semua</option>
            <option value="ONPROGRESS">Sedang Berjalan</option>
            <option value="DONE">Selesai</option>
            <option value="CANCEL">Batal</option>
          </select>
        `)}
      </div>
      <div class="bo-section-title">Kapal &amp; Pihak Terkait</div>
      <div class="ci-grid" style="margin-bottom:24px;">
        ${boFilterFieldHtml('Kapal', `<select id="boFilterVessel"><option value="">Pilih Kapal</option></select>`)}
        ${boFilterFieldHtml('Jenis Kapal', `<select id="boFilterVesselType"><option value="ALL">Semua</option></select>`)}
        ${boFilterFieldHtml('Surveyor', `<select id="boFilterSurveyor"><option value="">Pilih Klien</option></select>`)}
        ${boFilterFieldHtml('Unit FC', `<select id="boFilterUnitFc"><option value="">Pilih Unit</option></select>`)}
      </div>
      <div class="bo-section-title">Penanganan</div>
      <div class="ci-grid">
        ${boFilterFieldHtml('Mooring', `<select id="boFilterMooring"><option value="">Pilih Klien</option></select>`)}
        ${boFilterFieldHtml('Fender', `<select id="boFilterFender"><option value="">Pilih Klien</option></select>`)}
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

function renderBookingSingleOrder(contentEl) {
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Order Tunggal</h1>
      <div class="breadcrumb">Shipping Order / Reguler <span class="current">/ Order Tunggal</span></div>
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
  const headers = ['Status', 'Jenis Pengiriman', 'Kapal', 'Jenis Kapal', 'PBM', 'Nomor Booking', 'ETA', 'Rencana Muat', 'Kargo Akhir', 'Pemuatan Selesai', 'Join Cargo', 'Kode Join Cargo'];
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
  renderBookingOrderForm(document.getElementById('content'));
}

// --- Booking Order Form (Tambah) ---

const BOF_COUNTRIES = ['Indonesia', 'Singapura', 'Malaysia', 'China', 'Jepang', 'Korea Selatan'];
const BOF_CARGO_TYPES = ['Batu Bara', 'Nikel', 'Pupuk', 'Semen', 'Container', 'General Cargo'];
const BOF_AGENTS = ['PT. WAHYU LANGGENG', 'PT. SAMUDERA AGENCY', 'PT. PELAYARAN NUSANTARA'];
const BOF_SURVEYORS = ['PT. SUCOFINDO', 'PT. SURVEYOR INDONESIA', 'PT. GEOSERVICES'];

let BOF_ID_SEQ = 1;
const BOF_STATE = { shippingInstructions: [], form3Ds: [] };

function bofFieldHtml(label, inputHtml, required) {
  return `<div class="ci-field"><label>${label}${required ? ' <span class="req">*</span>' : ''}</label>${inputHtml}</div>`;
}

function bofOptionsHtml(values) {
  return values.map(v => `<option value="${pcEscapeHtml(v)}">${pcEscapeHtml(v)}</option>`).join('');
}

function bofVesselSectionHtml() {
  const vessels = [...new Set(BO_MOCK_DATA.map(r => r.vessel))];
  return `
    <div class="bo-card">
      <div class="bof-hint-row">
        <div class="bo-section-title" style="margin:0;">Choose Available Vessel</div>
        <span>Click <a class="bof-link" onclick="bofAddVessel()">disini</a> untuk tambah kapal</span>
      </div>
      <div class="ci-grid">
        ${bofFieldHtml('Vessel', `<select id="bofVessel"><option value="">Pilih Kapal</option>${bofOptionsHtml(vessels)}</select>`, true)}
        ${bofFieldHtml('Vessel Type', `
          <div style="display:flex;gap:24px;height:42px;align-items:center;">
            <label style="font-weight:400;display:flex;align-items:center;gap:6px;"><input type="radio" name="bofVesselType" value="Gear"> Gear</label>
            <label style="font-weight:400;display:flex;align-items:center;gap:6px;"><input type="radio" name="bofVesselType" value="Gearless"> Gearless</label>
          </div>
        `, true)}
      </div>
    </div>
  `;
}

function bofDetailSectionHtml() {
  const mtInputHtml = (id) => `
    <div style="position:relative;">
      <input type="number" id="${id}" style="padding-right:44px;">
      <span style="position:absolute;right:1px;top:1px;bottom:1px;background:#eef1f4;border-left:1px solid #cdd3d9;border-radius:0 4px 4px 0;display:flex;align-items:center;padding:0 12px;font-size:13px;color:#555;">MT</span>
    </div>
  `;
  return `
    <div class="bo-card">
      <div class="ci-grid" style="margin-bottom:22px;">
        ${bofFieldHtml('Estimate Arrival', `<input type="text" id="bofEta" placeholder="dd-MM-yyyy">`, true)}
        ${bofFieldHtml('Estimate Departure', `<input type="text" id="bofEtd" placeholder="dd-MM-yyyy">`, true)}
        ${bofFieldHtml('Country Destination', `<select id="bofCountry"><option value="">Pilih Negara</option>${bofOptionsHtml(BOF_COUNTRIES)}</select>`)}
        ${bofFieldHtml('Shipping Destination', `<input type="text" id="bofShippingDestination">`)}
      </div>
      <div class="ci-grid" style="margin-bottom:22px;">
        <div class="ci-field">
          <label>Loading Point <a class="bof-link" style="margin-left:8px;font-weight:600;font-size:13px;" onclick="bofAddLoadingPoint()">Tambah Loading Point</a></label>
          <select id="bofLoadingPoint"><option value="">Pilih Loading Point</option></select>
        </div>
        ${bofFieldHtml('Stowage Plan', mtInputHtml('bofStowagePlan'))}
        ${bofFieldHtml('Cargo Loading Plan', mtInputHtml('bofCargoLoadingPlan'))}
        ${bofFieldHtml('Scope of Work', `
          <select id="bofScopeOfWork">
            <option value="LOADING">LOADING</option>
            <option value="DISCHARGING">DISCHARGING</option>
            <option value="LOADING_DISCHARGING">LOADING &amp; DISCHARGING</option>
          </select>
        `)}
      </div>
      <div class="ci-grid">
        ${bofFieldHtml('Kind of Cargo', `<select id="bofKindOfCargo"><option value="">Pilih Payload Type</option>${bofOptionsHtml(BOF_CARGO_TYPES)}</select>`)}
        ${bofFieldHtml('Lay Can From', `<input type="text" id="bofLayCanFrom" placeholder="dd-MM-yyyy">`)}
        ${bofFieldHtml('Lay Can to', `<input type="text" id="bofLayCanTo" placeholder="dd-MM-yyyy">`)}
        ${bofFieldHtml('Agent', `<select id="bofAgent"><option value="">Pilih Agent</option>${bofOptionsHtml(BOF_AGENTS)}</select>`)}
      </div>
    </div>
  `;
}

function bofSurveyorSectionHtml() {
  return `
    <div class="bo-card">
      <div class="bo-section-title">Surveyor</div>
      <div class="ci-field" style="max-width:420px;">
        <select id="bofSurveyor"><option value="">Pilih Client</option>${bofOptionsHtml(BOF_SURVEYORS)}</select>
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
    <div class="bof-row">
      <div class="bof-row-fields${isF3d ? ' has-valid' : ''}">
        <input type="text" value="${pcEscapeHtml(row.value)}" placeholder="${isF3d ? 'DP Number' : 'Shipping Instruction Number'}" oninput="bofUpdateRowValue('${kind}', ${row.id}, this.value)">
        <div class="bof-file-cell">
          ${row.fileName ? `
            <input type="text" value="${pcEscapeHtml(row.fileName)}" readonly>
            <button type="button" class="doc-btn doc-btn-download" title="Unduh" onclick="bofDownloadFile('${kind}', ${row.id})">&#8681;</button>
            <button type="button" class="doc-btn doc-btn-delete" title="Hapus File" onclick="bofClearFile('${kind}', ${row.id})">&#128465;</button>
          ` : `<input type="file" onchange="bofFileChange('${kind}', ${row.id}, this)">`}
        </div>
        ${isF3d ? `<div class="bof-valid-cell"><span class="status-pill status-pending">${pcEscapeHtml(row.valid)}</span></div>` : ''}
      </div>
      <button type="button" class="bof-row-del-btn" onclick="bofRemoveRow('${kind}', ${row.id})" title="Hapus baris">&times;</button>
    </div>
  `;
}

function bofRowListHtml(kind) {
  const isF3d = kind === 'f3d';
  const rows = bofListFor(kind);
  const title = isF3d ? 'Form 3Ds' : 'Shipping Instructions';
  const numberLabel = isF3d ? 'DP Number' : 'Shipping Instruction Number';
  const fileLabel = isF3d ? 'Form 3D File' : 'Shipping Instruction File';
  return `
    <div class="bo-card" id="${isF3d ? 'bofForm3dCard' : 'bofSiCard'}">
      <div class="bo-section-title">${title}</div>
      <div class="bof-row-list-head">
        <div class="bof-row-list-head-labels${isF3d ? ' has-valid' : ''}">
          <span>${numberLabel}</span>
          <span>${fileLabel}</span>
          ${isF3d ? `<span style="text-align:center;">Valid <span title="Divalidasi oleh Master User setelah dokumen diperiksa" style="cursor:help;">&#9432;</span></span>` : ''}
        </div>
        <button type="button" class="bof-row-add-btn" onclick="bofAddRow('${kind}')" title="Tambah">+</button>
      </div>
      ${rows.length ? rows.map(row => bofRowHtml(kind, row)).join('') : `<div class="bof-empty">${title} is empty</div>`}
    </div>
  `;
}

function bofRefreshRowList(kind) {
  const el = document.getElementById(kind === 'f3d' ? 'bofForm3dCard' : 'bofSiCard');
  if (el) el.outerHTML = bofRowListHtml(kind);
}

function bofAddRow(kind) {
  bofListFor(kind).push({ id: BOF_ID_SEQ++, value: '', file: null, fileName: '', valid: kind === 'f3d' ? 'Pending' : undefined });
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

function bofFileChange(kind, id, inputEl) {
  const row = bofListFor(kind).find(r => r.id === id);
  const file = inputEl.files && inputEl.files[0];
  if (row && file) {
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
  if (!row || !row.file) return;
  const url = URL.createObjectURL(row.file);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function bofAddVessel() {
  alert('Tambah Kapal — formulir akan segera hadir.');
}

function bofAddLoadingPoint() {
  alert('Tambah Loading Point — formulir akan segera hadir.');
}

function bofNextStep() {
  const vessel = document.getElementById('bofVessel').value;
  const eta = document.getElementById('bofEta').value.trim();
  const etd = document.getElementById('bofEtd').value.trim();
  if (!vessel || !eta || !etd) {
    alert('Lengkapi Vessel, Estimate Arrival, dan Estimate Departure terlebih dahulu.');
    return;
  }
  alert('Booking Order — langkah berikutnya akan segera hadir.');
}

function renderBookingOrderForm(contentEl) {
  BOF_STATE.shippingInstructions = [];
  BOF_STATE.form3Ds = [];
  BOF_ID_SEQ = 1;
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Booking Order</h1>
      <div class="breadcrumb"><a class="bof-link" onclick="renderBookingSingleOrder(document.getElementById('content'))">Shipping Order / Reguler / Order Tunggal</a> <span class="current">/ Tambah</span></div>
    </div>
    <div class="bo-section-title" style="font-size:16px;">Booking Order Form</div>
    ${bofVesselSectionHtml()}
    ${bofDetailSectionHtml()}
    ${bofSurveyorSectionHtml()}
    ${bofRowListHtml('si')}
    ${bofRowListHtml('f3d')}
    <div class="ci-actions">
      <button type="button" class="btn btn-outline" onclick="renderBookingSingleOrder(document.getElementById('content'))">Batal</button>
      <button type="button" class="btn btn-next" onclick="bofNextStep()">Next Step</button>
    </div>
  `;
}

function boEdit(bookNumber) {
  alert('Edit Shipping Order ' + bookNumber + ' — segera hadir.');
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
