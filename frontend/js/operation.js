const OP_API_BASE = window.API_ORIGIN + '/api/operation';
let OP_DATA = [];

let opFormOpen = false;
let opPageSize = 10;
let opCurrentPage = 1;
let opFilteredData = OP_DATA;

function opFilterFieldHtml(label, inputHtml) {
  return `<div class="ci-field"><label>${label}</label>${inputHtml}</div>`;
}

function opAddBarHtml() {
  return `
    <div class="op-add-bar" onclick="opToggleForm()">
      <span class="op-add-icon">+</span>
      <div class="op-add-bar-text">
        <div class="op-add-bar-title">Tambah Aktivitas Kapal</div>
        <div class="op-add-bar-sub">Vessel Info · Datang · Berangkat · Muatan</div>
      </div>
      <span class="op-add-bar-chevron ${opFormOpen ? 'open' : ''}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
      </span>
    </div>
  `;
}

function opFormPanelHtml() {
  return `
    <div class="bo-card" id="opFormPanel" style="${opFormOpen ? '' : 'display:none;'}">
      <div class="op-form-grid">
        ${opFilterFieldHtml('Tugboat — Nama Kapal', `<input type="text" id="opInputNamaKapalTugboat" placeholder="Nama kapal tugboat">`)}
        ${opFilterFieldHtml('Tugboat — GT', `<input type="text" id="opInputGtTugboat" placeholder="GT">`)}
        ${opFilterFieldHtml('Barge — Nama Kapal', `<input type="text" id="opInputNamaKapalBarge" placeholder="Nama kapal barge">`)}
        ${opFilterFieldHtml('Barge — GT', `<input type="text" id="opInputGtBarge" placeholder="GT">`)}
        ${opFilterFieldHtml('Bendera', `<input type="text" id="opInputBendera" placeholder="Bendera">`)}
        ${opFilterFieldHtml('Datang — Tanggal', `<input type="datetime-local" id="opInputDatangTanggal">`)}
        ${opFilterFieldHtml('Datang — Pelabuhan Asal', `<input type="text" id="opInputDatangPelabuhanAsal" placeholder="Pelabuhan asal">`)}
        ${opFilterFieldHtml('Berangkat — Tanggal', `<input type="datetime-local" id="opInputBerangkatTanggal">`)}
        ${opFilterFieldHtml('Berangkat — Pelabuhan Tujuan', `<input type="text" id="opInputBerangkatPelabuhanTujuan" placeholder="Pelabuhan tujuan">`)}
        ${opFilterFieldHtml('Mother Vessel', `<input type="text" id="opInputMotherVessel" placeholder="Mother vessel">`)}
        ${opFilterFieldHtml('Bongkar (Ton / MTs / M3)', `<input type="text" id="opInputBongkar" placeholder="Bongkar">`)}
        ${opFilterFieldHtml('Muat (Ton / MTs / M3)', `<input type="text" id="opInputMuat" placeholder="Muat">`)}
        ${opFilterFieldHtml('Jenis Barang', `<input type="text" id="opInputJenisBarang" placeholder="Jenis barang">`)}
        ${opFilterFieldHtml('Pemilik / Agent Kapal', `<input type="text" id="opInputPemilikAgentKapal" placeholder="Pemilik / agent kapal">`)}
        <div class="ci-field" style="grid-column:span 1;">
          <label>Keterangan</label>
          <input type="text" id="opInputKeterangan" placeholder="Keterangan">
        </div>
        <div class="op-form-actions">
          <button class="btn btn-outline btn-icon" onclick="opCancelForm()">Batal</button>
          <button class="btn btn-simpan btn-icon" onclick="opAdd()">Simpan</button>
        </div>
      </div>
    </div>
  `;
}

function opFilterBarHtml() {
  const bulanOptions = [...new Set(OP_DATA.map(r => r.bulan).filter(Boolean))];
  const jenisOptions = [...new Set(OP_DATA.map(r => r.jenisBarang).filter(Boolean))];
  return `
    <div class="op-filter-bar">
      <div class="op-search-wrap">
        <span class="op-search-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </span>
        <input type="text" id="opSearchInput" placeholder="Cari kapal, pelabuhan, mother vessel…" oninput="opApplyFilters()">
      </div>
      <select id="opFilterBulan" onchange="opApplyFilters()">
        <option value="">Bulan: Semua</option>
        ${bulanOptions.map(b => `<option value="${b}">Bulan: ${b}</option>`).join('')}
      </select>
      <select id="opFilterJenisBarang" onchange="opApplyFilters()">
        <option value="">Jenis Barang: Semua</option>
        ${jenisOptions.map(j => `<option value="${j}">Jenis Barang: ${j}</option>`).join('')}
      </select>
      <div class="op-filter-bar-actions">
        <button class="btn btn-export btn-icon" onclick="opExport()">Ekspor</button>
      </div>
    </div>
  `;
}

function opFormatNumber(v) {
  if (v === undefined || v === null || v === '') return v;
  const n = Number(v);
  return isNaN(n) ? v : n.toLocaleString('en-US');
}

function opStackCellHtml(top, bottom, extraClass) {
  return `<td class="${extraClass || ''}"><div>${top}</div><div>${bottom}</div></td>`;
}

function opRowHtml(row, index) {
  return `
    <tr>
      <td style="text-align:center;">${index + 1}</td>
      ${opStackCellHtml(row.namaKapalTugboat, row.namaKapalBarge)}
      ${opStackCellHtml(opFormatNumber(row.gtTugboat), opFormatNumber(row.gtBarge), 'op-num')}
      <td>${row.bendera}</td>
      <td>${row.bulan}</td>
      <td>${row.datangTanggal}</td>
      <td>${row.datangPelabuhanAsal}</td>
      <td>${row.berangkatTanggal}</td>
      <td>${row.berangkatPelabuhanTujuan}</td>
      <td>${row.motherVessel || '<span class="bo-empty-cell">-</span>'}</td>
      <td class="op-num">${opFormatNumber(row.bongkar) || '<span class="bo-empty-cell">-</span>'}</td>
      <td class="op-num">${opFormatNumber(row.muat)}</td>
      <td>${row.jenisBarang}</td>
      <td>${row.pemilikAgentKapal || '<span class="bo-empty-cell">-</span>'}</td>
      <td>${row.keterangan || '<span class="bo-empty-cell">-</span>'}</td>
      <td class="doc-actions">
        <button class="doc-btn doc-btn-upload" onclick="opEdit('${row.namaKapalTugboat}')">Edit</button>
        <button class="doc-btn doc-btn-outline" onclick="opDetail('${row.namaKapalTugboat}')">Detail</button>
      </td>
    </tr>
  `;
}

function opPaginationHtml(total) {
  const start = total ? (opCurrentPage - 1) * opPageSize + 1 : 0;
  const end = Math.min(opCurrentPage * opPageSize, total);
  const pageCount = Math.max(1, Math.ceil(total / opPageSize));
  return `
    <div class="bo-pagination">
      <div class="bo-pagination-left">
        Tampilkan
        <select onchange="opChangePageSize(this.value)">
          ${[10, 25, 50].map(n => `<option value="${n}" ${n === opPageSize ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
        entri (Menampilkan ${start} sampai ${end} dari ${total} entri)
      </div>
      <div class="bo-pagination-nav">
        <button ${opCurrentPage === 1 ? 'disabled' : ''} onclick="opGoToPage(1)">«</button>
        <button ${opCurrentPage === 1 ? 'disabled' : ''} onclick="opGoToPage(${opCurrentPage - 1})">‹</button>
        <button class="active">${opCurrentPage}</button>
        <button ${opCurrentPage === pageCount ? 'disabled' : ''} onclick="opGoToPage(${opCurrentPage + 1})">›</button>
        <button ${opCurrentPage === pageCount ? 'disabled' : ''} onclick="opGoToPage(${pageCount})">»</button>
      </div>
    </div>
  `;
}

function opTableHtml(rows) {
  const start = (opCurrentPage - 1) * opPageSize;
  const pageRows = rows.slice(start, start + opPageSize);
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead>
          <tr>
            <th rowspan="2">NO</th>
            <th rowspan="2">NAMA KAPAL</th>
            <th rowspan="2">GT</th>
            <th rowspan="2">BENDERA</th>
            <th rowspan="2">BULAN</th>
            <th colspan="2" class="op-th-group"><span class="op-th-line">DATANG</span></th>
            <th colspan="3" class="op-th-group"><span class="op-th-line">BERANGKAT</span></th>
            <th rowspan="2">BONGKAR (TON / MTS / M3)</th>
            <th rowspan="2">MUAT (TON / MTS / M3)</th>
            <th rowspan="2">JENIS BARANG</th>
            <th rowspan="2">PEMILIK/ AGENT KAPAL</th>
            <th rowspan="2">KETERANGAN</th>
            <th rowspan="2">AKSI</th>
          </tr>
          <tr>
            <th>TANGGAL</th>
            <th>PELABUHAN ASAL</th>
            <th>TANGGAL</th>
            <th>PELABUHAN TUJUAN</th>
            <th>MOTHER VESSEL</th>
          </tr>
        </thead>
        <tbody>${pageRows.length ? pageRows.map(opRowHtml).join('') : `<tr><td colspan="16" class="bo-empty-cell" style="text-align:center;padding:24px;">Tidak ada data</td></tr>`}</tbody>
      </table>
      ${opPaginationHtml(rows.length)}
    </div>
  `;
}

async function renderOperation(contentEl) {
  opFormOpen = false;
  opCurrentPage = 1;
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Operasi</h1>
      <div class="breadcrumb">Operasi <span class="current">/ Aktivitas Kapal</span></div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  try {
    const res = await apiFetch(scopedUrl(OP_API_BASE));
    if (!res.ok) throw new Error(`API ${res.status}`);
    OP_DATA = await res.json();
    opFilteredData = OP_DATA;
    contentEl.innerHTML = `
      <div class="page-head">
        <h1>Operasi</h1>
        <div class="breadcrumb">Operasi <span class="current">/ Aktivitas Kapal</span></div>
      </div>
      ${opAddBarHtml()}
      ${opFormPanelHtml()}
      ${opFilterBarHtml()}
      ${opTableHtml(opFilteredData)}
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Operasi</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function opToggleForm() {
  opFormOpen = !opFormOpen;
  document.querySelector('.op-add-bar').outerHTML = opAddBarHtml();
  document.getElementById('opFormPanel').outerHTML = opFormPanelHtml();
}

function opCancelForm() {
  opFormOpen = false;
  document.querySelector('.op-add-bar').outerHTML = opAddBarHtml();
  document.getElementById('opFormPanel').outerHTML = opFormPanelHtml();
}

function opApplyFilters() {
  const term = (document.getElementById('opSearchInput').value || '').trim().toLowerCase();
  const bulan = document.getElementById('opFilterBulan').value;
  const jenisBarang = document.getElementById('opFilterJenisBarang').value;
  opFilteredData = OP_DATA.filter(row => {
    const haystack = [row.namaKapalTugboat, row.namaKapalBarge, row.datangPelabuhanAsal, row.berangkatPelabuhanTujuan, row.motherVessel].join(' ').toLowerCase();
    const matchesTerm = !term || haystack.includes(term);
    const matchesBulan = !bulan || row.bulan === bulan;
    const matchesJenisBarang = !jenisBarang || row.jenisBarang === jenisBarang;
    return matchesTerm && matchesBulan && matchesJenisBarang;
  });
  opCurrentPage = 1;
  opRefreshTable();
}

function opRefreshTable() {
  document.querySelector('.bo-table-wrap').outerHTML = opTableHtml(opFilteredData);
}

function opChangePageSize(value) {
  opPageSize = parseInt(value, 10);
  opCurrentPage = 1;
  opRefreshTable();
}

function opGoToPage(page) {
  opCurrentPage = page;
  opRefreshTable();
}

function opExportEsc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function opExport() {
  const bodyRows = opFilteredData.map((r, i) => `
    <tr>
      <td rowspan="2" style="vertical-align:middle;">${i + 1}</td>
      <td>${opExportEsc(r.namaKapalTugboat)}</td>
      <td>${opExportEsc(r.gtTugboat)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.bendera)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.bulan)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.datangTanggal)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.datangPelabuhanAsal)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.berangkatTanggal)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.berangkatPelabuhanTujuan)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.motherVessel)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.bongkar)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.muat)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.jenisBarang)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.pemilikAgentKapal)}</td>
      <td rowspan="2" style="vertical-align:middle;">${opExportEsc(r.keterangan)}</td>
    </tr>
    <tr>
      <td>${opExportEsc(r.namaKapalBarge)}</td>
      <td>${opExportEsc(r.gtBarge)}</td>
    </tr>
  `).join('');
  const html = `
    <table border="1">
      <thead>
        <tr>
          <th rowspan="2">NO</th>
          <th rowspan="2">NAMA KAPAL</th>
          <th rowspan="2">GT</th>
          <th rowspan="2">BENDERA</th>
          <th rowspan="2">BULAN</th>
          <th colspan="2">DATANG</th>
          <th colspan="3">BERANGKAT</th>
          <th rowspan="2">BONGKAR (TON / MTS / M3)</th>
          <th rowspan="2">MUAT (TON / MTS / M3)</th>
          <th rowspan="2">JENIS BARANG</th>
          <th rowspan="2">PEMILIK/ AGENT KAPAL</th>
          <th rowspan="2">KETERANGAN</th>
        </tr>
        <tr>
          <th>TANGGAL</th>
          <th>PELABUHAN ASAL</th>
          <th>TANGGAL</th>
          <th>PELABUHAN TUJUAN</th>
          <th>MOTHER VESSEL</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
  `;
  const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'operation.xls';
  a.click();
  URL.revokeObjectURL(url);
}

async function opAdd() {
  const namaKapalTugboat = document.getElementById('opInputNamaKapalTugboat').value.trim();
  const namaKapalBarge = document.getElementById('opInputNamaKapalBarge').value.trim();
  if (!namaKapalTugboat || !namaKapalBarge) {
    alert('Nama Kapal Tugboat dan Barge wajib diisi.');
    return;
  }
  const payload = {
    namaKapalTugboat,
    gtTugboat: document.getElementById('opInputGtTugboat').value.trim(),
    namaKapalBarge,
    gtBarge: document.getElementById('opInputGtBarge').value.trim(),
    bendera: document.getElementById('opInputBendera').value.trim(),
    datangTanggal: document.getElementById('opInputDatangTanggal').value,
    datangPelabuhanAsal: document.getElementById('opInputDatangPelabuhanAsal').value.trim(),
    berangkatTanggal: document.getElementById('opInputBerangkatTanggal').value,
    berangkatPelabuhanTujuan: document.getElementById('opInputBerangkatPelabuhanTujuan').value.trim(),
    motherVessel: document.getElementById('opInputMotherVessel').value.trim(),
    bongkar: document.getElementById('opInputBongkar').value.trim(),
    muat: document.getElementById('opInputMuat').value.trim(),
    jenisBarang: document.getElementById('opInputJenisBarang').value.trim(),
    pemilikAgentKapal: document.getElementById('opInputPemilikAgentKapal').value.trim(),
    keterangan: document.getElementById('opInputKeterangan').value.trim(),
  };
  try {
    const res = await apiFetch(OP_API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    await renderOperation(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan: ' + err.message);
  }
}

function opEdit(namaKapalTugboat) {
  alert('Edit Operasi ' + namaKapalTugboat + ' — segera hadir.');
}

function opDetail(namaKapalTugboat) {
  alert('Detail Operasi ' + namaKapalTugboat + ' — segera hadir.');
}
