const MASTER_API_BASE = '/api/master';

function masterSidebarNavHtml() {
  return `
    <div class="nav-item active" data-page="master-dashboard" onclick="masterShowDashboard()">
      <span class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg></span><span class="nav-label"> Pelanggan</span>
    </div>
    <div class="nav-item" data-page="tongkang" onclick="renderTongkangList(document.getElementById('content'))">
      <span class="nav-icon">${MASTER_KPI_ICONS.barge}</span><span class="nav-label"> Tongkang (Barges)</span>
    </div>
    <div class="nav-item" data-page="discharge-monitoring" onclick="renderDischargeMonitoring(document.getElementById('content'))">
      <span class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span><span class="nav-label"> Discharge Monitoring</span>
    </div>
  `;
}

function masterSetActiveNav(dataPage) {
  document.querySelectorAll('.nav-item').forEach(i => i.classList.toggle('active', i.dataset.page === dataPage));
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
    : '<div class="placeholder-box">Tidak ada pelanggan yang cocok.</div>';
  if (countEl) countEl.textContent = `${customers.length} pelanggan`;
}

function masterFilterCustomers(query) {
  const q = query.trim().toLowerCase();
  const filtered = q ? MASTER_CUSTOMERS_CACHE.filter(c => c.name.toLowerCase().includes(q)) : MASTER_CUSTOMERS_CACHE;
  masterRenderCustomerGrid(filtered);
}

async function masterShowDashboard() {
  MASTER_VIEW_CUSTOMER_ID = null;
  masterSetActiveNav('master-dashboard');
  const contentEl = document.getElementById('content');
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Pelanggan</h1>
      <div class="breadcrumb">Master <span class="current">/ Pelanggan</span></div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  try {
    const res = await apiFetch(MASTER_API_BASE + '/customers');
    if (!res.ok) throw new Error(`API ${res.status}`);
    const customers = await res.json();
    MASTER_CUSTOMERS_CACHE = customers;
    contentEl.innerHTML = `
      <div class="page-head">
        <h1>Pelanggan</h1>
        <div class="breadcrumb">Master <span class="current">/ Pelanggan</span></div>
      </div>
      <div class="master-toolbar">
        <div class="master-toolbar-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" placeholder="Cari pelanggan…" oninput="masterFilterCustomers(this.value)" />
        </div>
        <div class="master-toolbar-count" id="masterCustomerCount">${customers.length} pelanggan</div>
      </div>
      <div class="master-customer-grid" id="masterCustomerGrid"></div>
    `;
    masterRenderCustomerGrid(customers);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Pelanggan</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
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
      <div class="breadcrumb"><a href="#" onclick="masterShowDashboard(); return false;">Pelanggan</a> <span class="current">/ ${customerName}</span></div>
    </div>
    <div class="master-readonly-banner">Hanya baca — melihat ${customerName} sebagai Master</div>
    <div style="margin-bottom:16px;">${tabsHtml}</div>
    <div id="masterSectionContent"></div>
  `;

  const sectionEl = document.getElementById('masterSectionContent');
  Promise.resolve(section.render(sectionEl)).then(() => {
    sectionEl.querySelectorAll('button, input, textarea, select').forEach(el => { el.disabled = true; });
  });
}
