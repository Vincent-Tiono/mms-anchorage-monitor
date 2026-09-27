const VS_API_BASE = window.API_ORIGIN + '/api/vessel-scheduler';
const VS_COUNTRIES = [
  'Afghanistan', 'Albania', 'Aljazair', 'Andorra', 'Angola', 'Antigua dan Barbuda', 'Argentina', 'Armenia',
  'Australia', 'Austria', 'Azerbaijan', 'Bahama', 'Bahrain', 'Bangladesh', 'Barbados', 'Belarus', 'Belgia',
  'Belize', 'Benin', 'Bhutan', 'Bolivia', 'Bosnia dan Herzegovina', 'Botswana', 'Brasil', 'Brunei', 'Bulgaria',
  'Burkina Faso', 'Burundi', 'Tanjung Verde', 'Kamboja', 'Kamerun', 'Kanada', 'Republik Afrika Tengah', 'Chad',
  'Chili', 'Tiongkok', 'Kolombia', 'Komoro', 'Kongo', 'Kosta Rika', 'Kroasia', 'Kuba', 'Siprus', 'Ceko',
  'Republik Demokratik Kongo', 'Denmark', 'Djibouti', 'Dominika', 'Republik Dominika', 'Ekuador', 'Mesir',
  'El Salvador', 'Guinea Khatulistiwa', 'Eritrea', 'Estonia', 'Eswatini', 'Etiopia', 'Fiji', 'Finlandia', 'Prancis',
  'Gabon', 'Gambia', 'Georgia', 'Jerman', 'Ghana', 'Yunani', 'Grenada', 'Guatemala', 'Guinea', 'Guinea-Bissau',
  'Guyana', 'Haiti', 'Honduras', 'Hong Kong', 'Hungaria', 'Islandia', 'India', 'Indonesia', 'Iran', 'Irak',
  'Irlandia', 'Israel', 'Italia', 'Pantai Gading', 'Jamaika', 'Jepang', 'Yordania', 'Kazakhstan', 'Kenya', 'Kiribati',
  'Kuwait', 'Kirgizstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia', 'Libya', 'Liechtenstein', 'Lituania',
  'Luksemburg', 'Madagaskar', 'Malawi', 'Malaysia', 'Maladewa', 'Mali', 'Malta', 'Kepulauan Marshall', 'Mauritania',
  'Mauritius', 'Meksiko', 'Mikronesia', 'Moldova', 'Monako', 'Mongolia', 'Montenegro', 'Maroko', 'Mozambik',
  'Myanmar', 'Namibia', 'Nauru', 'Nepal', 'Belanda', 'Selandia Baru', 'Nikaragua', 'Niger', 'Nigeria',
  'Korea Utara', 'Makedonia Utara', 'Norwegia', 'Oman', 'Pakistan', 'Palau', 'Palestina', 'Panama',
  'Papua Nugini', 'Paraguay', 'Peru', 'Filipina', 'Polandia', 'Portugal', 'Qatar', 'Rumania', 'Rusia',
  'Rwanda', 'Saint Kitts dan Nevis', 'Saint Lucia', 'Saint Vincent dan Grenadines', 'Samoa', 'San Marino',
  'Sao Tome dan Principe', 'Arab Saudi', 'Senegal', 'Serbia', 'Seychelles', 'Sierra Leone', 'Singapura',
  'Slowakia', 'Slovenia', 'Kepulauan Solomon', 'Somalia', 'Afrika Selatan', 'Korea Selatan', 'Sudan Selatan', 'Spanyol',
  'Sri Lanka', 'Sudan', 'Suriname', 'Swedia', 'Swiss', 'Suriah', 'Taiwan', 'Tajikistan', 'Tanzania',
  'Thailand', 'Timor Leste', 'Togo', 'Tonga', 'Trinidad dan Tobago', 'Tunisia', 'Turki', 'Turkmenistan',
  'Tuvalu', 'Uganda', 'Ukraina', 'Uni Emirat Arab', 'Inggris', 'Amerika Serikat', 'Uruguay',
  'Uzbekistan', 'Vanuatu', 'Vatikan', 'Venezuela', 'Vietnam', 'Yaman', 'Zambia', 'Zimbabwe',
];
let VS_DATA = [];

let vsFormOpen = false;
let vsPageSize = 10;
let vsCurrentPage = 1;
let vsFilteredData = VS_DATA;

function vsFilterFieldHtml(label, inputHtml) {
  return `<div class="ci-field"><label>${label}</label>${inputHtml}</div>`;
}

function vsAddBarHtml() {
  return `
    <div class="op-add-bar" onclick="vsToggleForm()">
      <span class="op-add-icon">+</span>
      <div class="op-add-bar-text">
        <div class="op-add-bar-title">Tambah Jadwal Vessel</div>
        <div class="op-add-bar-sub">Nama Vessel · Bendera · Quantity · Laycan · Tipe Vessel · Blending</div>
      </div>
      <span class="op-add-bar-chevron ${vsFormOpen ? 'open' : ''}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </span>
    </div>
  `;
}

function vsFormPanelHtml() {
  return `
    <div class="bo-card" id="vsFormPanel" style="${vsFormOpen ? '' : 'display:none;'}">
      <div class="op-form-grid">
        ${vsFilterFieldHtml('Nama Vessel', `<input type="text" id="vsInputNamaVessel" placeholder="Nama vessel">`)}
        ${vsFilterFieldHtml('Bendera', `<select id="vsInputBendera"><option value="">Pilih negara</option>${VS_COUNTRIES.map(c => `<option value="${c}">${c}</option>`).join('')}</select>`)}
        ${vsFilterFieldHtml('Quantity', `<input type="text" id="vsInputQuantity" placeholder="Quantity" inputmode="numeric" oninput="this.value=this.value.replace(/[^0-9]/g,'')">`)}
        ${vsFilterFieldHtml('Tipe Vessel', `<select id="vsInputTipeVessel"><option value="">Pilih tipe</option><option value="Geared">Geared</option><option value="Gearless">Gearless</option></select>`)}
        ${vsFilterFieldHtml('Blending', `<select id="vsInputBlending"><option value="">Pilih</option><option value="Ya">Ya</option><option value="Tidak">Tidak</option></select>`)}
        ${vsFilterFieldHtml('Laycan Start', `<input type="datetime-local" id="vsInputLaycanStart">`)}
        ${vsFilterFieldHtml('Laycan End', `<input type="datetime-local" id="vsInputLaycanEnd">`)}
        <div class="op-form-actions">
          <button class="btn btn-outline btn-icon" onclick="vsCancelForm()">Batal</button>
          <button class="btn btn-simpan btn-icon" onclick="vsAdd()">Simpan</button>
        </div>
      </div>
    </div>
  `;
}

function vsFilterBarHtml() {
  const tipeOptions = [...new Set(VS_DATA.map(r => r.tipeVessel).filter(Boolean))];
  return `
    <div class="op-filter-bar">
      <div class="op-search-wrap">
        <span class="op-search-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </span>
        <input type="text" id="vsSearchInput" placeholder="Cari nama vessel, blending…" oninput="vsApplyFilters()">
      </div>
      <select id="vsFilterTipeVessel" onchange="vsApplyFilters()">
        <option value="">Tipe Vessel: Semua</option>
        ${tipeOptions.map(t => `<option value="${t}">Tipe Vessel: ${t}</option>`).join('')}
      </select>
      <div class="op-filter-bar-actions">
        <button class="btn btn-export btn-icon" onclick="vsExport()">Ekspor</button>
      </div>
    </div>
  `;
}

function vsRowHtml(row, index) {
  return `
    <tr>
      <td style="text-align:center;">${index + 1}</td>
      <td>${row.namaVessel}</td>
      <td>${row.bendera}</td>
      <td>${row.quantity}</td>
      <td>${row.tipeVessel}</td>
      <td>${row.blending || '<span class="bo-empty-cell">-</span>'}</td>
      <td>${row.laycanStart}</td>
      <td>${row.laycanEnd}</td>
      <td class="doc-actions">
        <button class="doc-btn doc-btn-upload" onclick="vsEdit('${row.namaVessel}')">Edit</button>
        <button class="doc-btn doc-btn-outline" onclick="vsDetail('${row.namaVessel}')">Detail</button>
      </td>
    </tr>
  `;
}

function vsPaginationHtml(total) {
  const start = total ? (vsCurrentPage - 1) * vsPageSize + 1 : 0;
  const end = Math.min(vsCurrentPage * vsPageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / vsPageSize));
  return `
    <div class="bo-pagination">
      <div class="bo-pagination-left">
        Tampilkan
        <select onchange="vsChangePageSize(this.value)">
          ${[10, 25, 50].map(n => `<option value="${n}" ${n === vsPageSize ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
        entri (Menampilkan ${start} sampai ${end} dari ${total} entri)
      </div>
      <div class="bo-pagination-nav">
        <button ${vsCurrentPage === 1 ? 'disabled' : ''} onclick="vsGoToPage(1)">«</button>
        <button ${vsCurrentPage === 1 ? 'disabled' : ''} onclick="vsGoToPage(${vsCurrentPage - 1})">‹</button>
        <button class="active">${vsCurrentPage}</button>
        <button ${vsCurrentPage === pageCount ? 'disabled' : ''} onclick="vsGoToPage(${vsCurrentPage + 1})">›</button>
        <button ${vsCurrentPage === pageCount ? 'disabled' : ''} onclick="vsGoToPage(${pageCount})">»</button>
      </div>
    </div>
  `;
}

function vsTableHtml(rows) {
  const start = (vsCurrentPage - 1) * vsPageSize;
  const pageRows = rows.slice(start, start + vsPageSize);
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead>
          <tr>
            <th>NO</th>
            <th>NAMA VESSEL</th>
            <th>BENDERA</th>
            <th>QUANTITY</th>
            <th>TIPE VESSEL</th>
            <th>BLENDING</th>
            <th>LAYCAN START</th>
            <th>LAYCAN END</th>
            <th>AKSI</th>
          </tr>
        </thead>
        <tbody>${pageRows.length ? pageRows.map(vsRowHtml).join('') : `<tr><td colspan="9" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`}</tbody>
      </table>
      ${vsPaginationHtml(rows.length)}
    </div>
  `;
}

async function renderVesselScheduler(contentEl) {
  vsFormOpen = false;
  vsCurrentPage = 1;
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Penjadwalan Kapal</h1>
      <div class="breadcrumb">Penjadwalan Kapal</div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  try {
    const res = await apiFetch(scopedUrl(VS_API_BASE));
    if (!res.ok) throw new Error(`API ${res.status}`);
    VS_DATA = await res.json();
    vsFilteredData = VS_DATA;
    contentEl.innerHTML = `
      <div class="page-head">
        <h1>Penjadwalan Kapal</h1>
        <div class="breadcrumb">Penjadwalan Kapal</div>
      </div>
      ${vsAddBarHtml()}
      ${vsFormPanelHtml()}
      ${vsFilterBarHtml()}
      ${vsTableHtml(vsFilteredData)}
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Penjadwalan Kapal</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function vsToggleForm() {
  vsFormOpen = !vsFormOpen;
  document.querySelector('.op-add-bar').outerHTML = vsAddBarHtml();
  document.getElementById('vsFormPanel').outerHTML = vsFormPanelHtml();
}

function vsCancelForm() {
  vsFormOpen = false;
  document.querySelector('.op-add-bar').outerHTML = vsAddBarHtml();
  document.getElementById('vsFormPanel').outerHTML = vsFormPanelHtml();
}

function vsApplyFilters() {
  const term = (document.getElementById('vsSearchInput').value || '').trim().toLowerCase();
  const tipeVessel = document.getElementById('vsFilterTipeVessel').value;
  vsFilteredData = VS_DATA.filter(row => {
    const haystack = [row.namaVessel, row.blending].join(' ').toLowerCase();
    const matchesTerm = !term || haystack.includes(term);
    const matchesTipeVessel = !tipeVessel || row.tipeVessel === tipeVessel;
    return matchesTerm && matchesTipeVessel;
  });
  vsCurrentPage = 1;
  vsRefreshTable();
}

function vsRefreshTable() {
  document.querySelector('.bo-table-wrap').outerHTML = vsTableHtml(vsFilteredData);
}

function vsChangePageSize(value) {
  vsPageSize = parseInt(value, 10);
  vsCurrentPage = 1;
  vsRefreshTable();
}

function vsGoToPage(page) {
  vsCurrentPage = page;
  vsRefreshTable();
}

function vsExportEsc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function vsExport() {
  const bodyRows = vsFilteredData.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${vsExportEsc(r.namaVessel)}</td>
      <td>${vsExportEsc(r.bendera)}</td>
      <td>${vsExportEsc(r.quantity)}</td>
      <td>${vsExportEsc(r.tipeVessel)}</td>
      <td>${vsExportEsc(r.blending)}</td>
      <td>${vsExportEsc(r.laycanStart)}</td>
      <td>${vsExportEsc(r.laycanEnd)}</td>
    </tr>
  `).join('');
  const html = `
    <table border="1">
      <thead>
        <tr>
          <th>NO</th>
          <th>NAMA VESSEL</th>
          <th>BENDERA</th>
          <th>QUANTITY</th>
          <th>TIPE VESSEL</th>
          <th>BLENDING</th>
          <th>LAYCAN START</th>
          <th>LAYCAN END</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
  const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'vessel-scheduler.xls';
  a.click();
  URL.revokeObjectURL(url);
}

async function vsAdd() {
  const namaVessel = document.getElementById('vsInputNamaVessel').value.trim();
  if (!namaVessel) {
    alert('Nama Vessel wajib diisi.');
    return;
  }
  const payload = {
    namaVessel,
    bendera: document.getElementById('vsInputBendera').value.trim(),
    quantity: document.getElementById('vsInputQuantity').value.trim(),
    laycanStart: document.getElementById('vsInputLaycanStart').value,
    laycanEnd: document.getElementById('vsInputLaycanEnd').value,
    tipeVessel: document.getElementById('vsInputTipeVessel').value.trim(),
    blending: document.getElementById('vsInputBlending').value.trim(),
  };
  try {
    const res = await apiFetch(VS_API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    await renderVesselScheduler(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan: ' + err.message);
  }
}

function vsEdit(namaVessel) {
  alert('Edit Penjadwalan Kapal ' + namaVessel + ' — segera hadir.');
}

function vsDetail(namaVessel) {
  alert('Detail Penjadwalan Kapal ' + namaVessel + ' — segera hadir.');
}
