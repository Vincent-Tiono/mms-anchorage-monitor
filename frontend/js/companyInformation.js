const API_BASE = '/api/company';

const CI_SECTIONS = ['general', 'penanggung-jawab', 'operator-pelaksana', 'kontak-keuangan'];
const CI_TAB_NAMES = ['General Info', 'Penanggung Jawab', 'Operator Pelaksana', 'Kontak Keuangan'];

const CI_FIELD_DEFS = {
  general: [
    { col: 'nama_pt', label: 'Nama PT', req: true, hint: 'Sesuai Akta' },
    { col: 'payment_currency', label: 'Payment Currency' },
    { col: 'email_pt', label: 'Email PT', req: true },
    { col: 'bank', label: 'Bank' },
    { col: 'nib', label: 'NIB' },
    { col: 'no_rekening', label: 'No. Rekening' },
    { col: 'npwp', label: 'NPWP' },
    { col: 'nama_pemilik_rekening', label: 'Nama Pemilik Rekening' },
    { col: 'alamat_pt', label: 'Alamat PT', type: 'textarea', hint: '(Sesuai Akta)' },
    { col: 'no_pkp2b_iup', label: 'No. PKP2B/IUP' },
    { col: 'alamat_surat_menyurat', label: 'Alamat Surat Menyurat', type: 'textarea', hint: '(diisi jika berbeda dengan alamat akta)', placeholder: 'Alamat' },
    { col: 'masa_berlaku_pkp2b_iup', label: 'Masa Berlaku PKP2B/IUP' },
    { col: 'tanda_registrasi_perusahaan', label: 'Tanda Registrasi Perusahaan' },
    { col: 'tanggal_diterbitkan', label: 'Tanggal Diterbitkan' },
  ],
  'penanggung-jawab': [
    { col: 'nama', label: 'Nama' },
    { col: 'nik', label: 'NIK' },
    { col: 'nomor_telepon', label: 'Nomor Telepon' },
  ],
  'operator-pelaksana': [
    { col: 'nama_perusahaan_agen', label: 'Nama Perusahaan / Agen' },
    { col: 'status_perusahaan', label: 'Status Perusahaan', type: 'select', options: ['Cabang', 'Pusat', 'Agen'] },
    { col: 'nama', label: 'Nama' },
    { col: 'email', label: 'Email' },
    { col: 'nomor_telepon', label: 'Nomor Telepon' },
  ],
  'kontak-keuangan': [
    { col: 'nama', label: 'Nama' },
    { col: 'email', label: 'Email' },
    { col: 'nomor_telepon', label: 'Nomor Telepon' },
  ],
};

function ciFieldHtml(section, def, value) {
  const id = `ci-${section}-${def.col}`;
  const req = def.req ? '<span class="req"> *</span>' : '';
  const hint = def.hint ? ` <span class="hint">${def.hint}</span>` : '';
  const val = value == null ? '' : value;
  let control;
  if (def.type === 'textarea') {
    control = `<textarea id="${id}" data-col="${def.col}" placeholder="${def.placeholder || ''}">${val}</textarea>`;
  } else if (def.type === 'select') {
    control = `<select id="${id}" data-col="${def.col}">${def.options.map(o =>
      `<option ${o === val ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  } else {
    control = `<input type="text" id="${id}" data-col="${def.col}" value="${val}" placeholder="${def.placeholder || ''}">`;
  }
  return `<div class="ci-field"><label>${def.label}${req}${hint}</label>${control}</div>`;
}

function ciActionsHtml(sectionIndex) {
  const next = sectionIndex < CI_SECTIONS.length - 1
    ? `<button class="btn btn-next" onclick="ciNext(${sectionIndex})">Next</button>` : '';
  return `<div class="ci-actions"><button class="btn btn-simpan" onclick="ciSave(${sectionIndex})">Simpan</button>${next}</div>`;
}

function ciPanelHtml(section, sectionIndex, data) {
  const fields = CI_FIELD_DEFS[section].map(def => ciFieldHtml(section, def, data[def.col])).join('');
  return `
    <div class="ci-panel${sectionIndex === 0 ? ' active' : ''}" data-ci-panel="${sectionIndex}">
      <h2 class="ci-panel-title">${CI_TAB_NAMES[sectionIndex]}</h2>
      <div class="ci-grid">${fields}</div>
      ${ciActionsHtml(sectionIndex)}
    </div>
  `;
}

function ciPageHtml(apiData) {
  const steps = CI_TAB_NAMES.map((name, i) => `
    <div class="ci-step${i === 0 ? ' active' : ''}" data-ci-tab="${i}" onclick="ciShowTab(${i})">
      <span class="ci-step-num">${i + 1}</span>
      <span class="ci-step-label">${name}</span>
    </div>
  `).join('');
  const panels = CI_SECTIONS.map((section, i) => ciPanelHtml(section, i, apiData[section] || {})).join('');

  return `
    <div class="page-head">
      <h1>Company Information</h1>
      <div class="breadcrumb">Company <span class="current">/ Information</span></div>
    </div>
    <div class="ci-card ci-layout">
      <div class="ci-steps">${steps}</div>
      <div class="ci-content">${panels}</div>
    </div>
  `;
}

async function renderCompanyInformation(contentEl) {
  contentEl.innerHTML = `<h1>Company Information</h1><div class="placeholder-box">Loading…</div>`;
  try {
    const res = await apiFetch(API_BASE);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    contentEl.innerHTML = ciPageHtml(data);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Company Information</h1><div class="placeholder-box">Failed to load: ${err.message}</div>`;
  }
}

function ciShowTab(i) {
  document.querySelectorAll('.ci-step').forEach(t => t.classList.toggle('active', t.dataset.ciTab == i));
  document.querySelectorAll('.ci-panel').forEach(p => p.classList.toggle('active', p.dataset.ciPanel == i));
}

function ciNext(fromIndex) {
  ciShowTab(fromIndex + 1);
}

async function ciSave(sectionIndex) {
  const section = CI_SECTIONS[sectionIndex];
  const panel = document.querySelector(`.ci-panel[data-ci-panel="${sectionIndex}"]`);
  const body = {};
  panel.querySelectorAll('[data-col]').forEach(el => { body[el.dataset.col] = el.value; });

  const btn = panel.querySelector('.btn-simpan');
  btn.disabled = true;
  try {
    const res = await apiFetch(`${API_BASE}/${section}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    alertDismissible(CI_TAB_NAMES[sectionIndex] + ' data tersimpan.', 'company-info-section-save');
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyimpan: ' + err.message);
  } finally {
    btn.disabled = false;
  }
}
