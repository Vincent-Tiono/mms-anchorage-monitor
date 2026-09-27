const BC_API = window.API_ORIGIN + '/api/bea-cukai';

function bcToggleNav() {
  document.getElementById('bcNavSubmenu').classList.toggle('open');
  document.getElementById('bcNavChevron').classList.toggle('open');
}

function bcFormatDate(d) {
  if (!d) return '-';
  const dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt.getTime())) return '-';
  return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function bcFormatDateTime(d) {
  if (!d) return '-';
  const dt = (d instanceof Date) ? d : new Date(d);
  if (isNaN(dt.getTime())) return '-';
  return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) + ' '
    + dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

const BC_STATUS_LABELS = {
  PROSES_PENELITIAN: { label: 'Menunggu Approve', cls: 'bc-pill-warn' },
  KONFIRMASI: { label: 'Konfirmasi', cls: 'bc-pill-info' },
  PENELITIAN_KEMBALI: { label: 'Penelitian Kembali', cls: 'bc-pill-warn' },
  DISETUJUI: { label: 'Disetujui', cls: 'bc-pill-ok' },
  DITOLAK: { label: 'Ditolak', cls: 'bc-pill-bad' },
};

// Tab 4/5's own Status column uses the customer's loading-completion vocabulary
// (docs/adr/0011's tab4MuatStatus) — a separate map from BC_STATUS_LABELS because the
// same PROSES_PENELITIAN value reads as "Menunggu Approve" on the KP-entry gate
// above but "Proses Penelitian" here, and BELUM_SUBMIT_DOKAP/MENUNGGU_RESPON_PETUGAS/
// SELESAI aren't bc_status values at all outside this tab.
const BC_MUAT_STATUS_LABELS = {
  BELUM_SUBMIT_DOKAP: { label: 'Belum Submit Dokap', cls: 'bc-pill-bad' },
  MENUNGGU_RESPON_PETUGAS: { label: 'Menunggu Respon Petugas', cls: 'bc-pill-info' },
  PROSES_PENELITIAN: { label: 'Proses Penelitian', cls: 'bc-pill-warn' },
  KONFIRMASI: { label: 'Konfirmasi', cls: 'bc-pill-info' },
  PENELITIAN_KEMBALI: { label: 'Penelitian Kembali', cls: 'bc-pill-warn' },
  DISETUJUI: { label: 'Disetujui', cls: 'bc-pill-ok' },
  SELESAI: { label: 'Selesai', cls: 'bc-pill-ok' },
};

function bcMuatStatusPillHtml(status) {
  const meta = BC_MUAT_STATUS_LABELS[status] || { label: status || '-', cls: 'bc-pill-info' };
  return `<span class="bc-pill ${meta.cls}">${meta.label}</span>`;
}

function bcStatusPillHtml(status) {
  const meta = BC_STATUS_LABELS[status] || { label: status || '-', cls: 'bc-pill-info' };
  return `<span class="bc-pill ${meta.cls}">${meta.label}</span>`;
}

const BC_ICONS = {
  vessel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20a2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1"/><path d="M4 18l-1-5h18l-1 5"/><path d="M6 13V7a1 1 0 0 1 1-1h4V3h2v3h1a5 5 0 0 1 5 5v2"/></svg>',
  proses: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20a2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1 2.4 2.4 0 0 1 2-1 2.4 2.4 0 0 1 2 1 2.4 2.4 0 0 0 2 1 2.4 2.4 0 0 0 2-1"/><rect x="4" y="9" width="16" height="6" rx="1"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
};

function bcKpiCardHtml(opts) {
  return `
    <div class="bc-kpi-card">
      <div class="bc-kpi-head">
        <span class="bc-kpi-icon bc-kpi-icon-${opts.tone}">${opts.icon}</span>
        <div class="bc-kpi-title">${opts.title}</div>
      </div>
      <div class="bc-kpi-body">${opts.body}</div>
      <div class="bc-kpi-caption">${opts.caption}</div>
    </div>
  `;
}

// Pengawasan Pabean section of the Master Beranda (masterShowBeranda in master.js).
// Loads and fails on its own so the other Beranda sections still render.
async function bcLoadBerandaSection(sectionEl, seq = MASTER_BERANDA_SEQ) {
  sectionEl.innerHTML = '<div class="placeholder-box">Memuat…</div>';
  try {
    const res = await apiFetch(BC_API + '/beranda' + masterBerandaQuery());
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    if (seq !== MASTER_BERANDA_SEQ) return;
    bcRenderBeranda(sectionEl, data);
  } catch (err) {
    if (err.message === 'unauthorized' || seq !== MASTER_BERANDA_SEQ) return;
    sectionEl.innerHTML = `<div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function bcRenderBeranda(container, data) {
  const kpi = data.kpi;

  container.innerHTML = `
    <div class="bc-kpi-row">
      ${bcKpiCardHtml({
        tone: 'blue', icon: BC_ICONS.vessel,
        title: 'Vessel Menunggu<br>Persetujuan Form 3D',
        body: `
          <div class="bc-kpi-value">${kpi.vesselMenungguForm3d} <span class="bc-kpi-unit">vessel</span></div>
          <a href="#" class="bc-kpi-link" onclick="mblOpenPreset(['REQUESTED'], masterBerandaRange()); return false;">Lihat →</a>
        `,
        caption: `Booking Order berstatus Requested (menunggu persetujuan Master), ETA~ETD ${masterBerandaPeriodLabel()}.`,
      })}
      ${bcKpiCardHtml({
        tone: 'amber', icon: BC_ICONS.proses,
        title: 'Vessel Sedang Proses Muat',
        body: `
          <div class="bc-kpi-value">${kpi.vesselSedangProsesMuat} <span class="bc-kpi-unit">vessel</span></div>
          <div class="bc-kpi-divider"></div>
          <div class="bc-kpi-sub-split">
            <div><span class="bc-kpi-sub-label">Geared</span> <b>${kpi.vesselSedangProsesMuatGeared}</b></div>
            <div><span class="bc-kpi-sub-label">Gearless</span> <b>${kpi.vesselSedangProsesMuatGearless}</b></div>
          </div>
          <a href="#" class="bc-kpi-link" onclick="mblOpenPreset(['APPROVED'], masterBerandaRange()); return false;">Lihat →</a>
        `,
        caption: `Booking Order berstatus Approved, ETA~ETD ${masterBerandaPeriodLabel()}.`,
      })}
      ${bcKpiCardHtml({
        tone: 'blue', icon: BC_ICONS.doc,
        title: 'Mother Vessel<br>Selesai Muat',
        body: `
          <div class="bc-kpi-value">${kpi.motherVesselSelesaiMuat} <span class="bc-kpi-unit">vessel</span></div>
          <a href="#" class="bc-kpi-link" onclick="mblOpenPreset(['CLEARED_OUTBOUND'], masterBerandaRange()); return false;">Lihat →</a>
        `,
        caption: `Booking Order berstatus Cleared Outbound (Dokumen PEB disetujui), ETA~ETD ${masterBerandaPeriodLabel()}.`,
      })}
    </div>
  `;
}

// Selesai Muat (docs/adr/0015) — recorded per vessel from Penelitian Tab 4. One-way: there is no undo.
function bcSelesaiMuatButtonHtml(bookingOrderId, vessel) {
  return `<button type="button" class="bor-btn bor-btn-solid" onclick="event.stopPropagation(); bcSelesaiMuat(${bookingOrderId}, '${escapeJsStr(vessel || '')}')">Selesai Muat</button>`;
}

async function bcSelesaiMuat(bookingOrderId, vessel) {
  if (!(await confirm(`Catat pemuatan ${vessel || 'vessel ini'} sudah selesai?\nTindakan ini tidak dapat dibatalkan.`))) return;
  try {
    await bcPostAction(`${BC_API}/booking-order/${bookingOrderId}/selesai-muat`, {});
    const berandaSection = document.getElementById('masterBerandaCustoms');
    if (berandaSection) await bcLoadBerandaSection(berandaSection);
    else await bcPenelitianSwitchTab(BC_PEN_STATE.activeTab);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mencatat Selesai Muat: ' + err.message);
  }
}

// =====================================================================================
// Penelitian — four saved filters over one dataset keyed on Form 3D number (docs/adr/0011).
// One shared table/filter engine (bcTableHtml/bcFilterBarHtml/bcApplyFilters) renders all
// four; each tab supplies its own columns, filters and row enrichment via BC_TAB_DEFS.
// =====================================================================================

const BC_PEN_API = BC_API + '/penelitian';

const BC_TABS = [
  { key: 'tab1', label: 'Pemasukan Mother Vessel' },
  { key: 'tab2', label: 'MV Waiting for Cargo' },
  { key: 'tab4', label: 'MV Proses Pemuatan' },
  { key: 'tab5', label: 'MV Selesai Pemuatan' },
];

const BC_PEN_STATE = { activeTab: 'tab1', rows: [], filtered: [], detail: null };

// --- Shared table + filter engine ----------------------------------------------------

function bcTableHtml(columns, rows, opts) {
  opts = opts || {};
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead><tr>${columns.map(c => `<th>${c.label}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.length ? rows.map((row, i) => `
            <tr${opts.onRowClick ? ` class="bc-row-clickable" onclick="${opts.onRowClick}(${i})"` : ''}>
              ${columns.map(c => `<td>${c.render(row, i)}</td>`).join('')}
            </tr>
          `).join('') : `<tr><td colspan="${columns.length}" class="bo-empty-cell">${opts.emptyText || 'Tidak ada data.'}</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

function bcFilterFieldHtml(tabKey, field) {
  const id = `bcFilter_${tabKey}_${field.key}`;
  if (field.type === 'select') {
    return `<div class="bc-filter-field"><label>${escapeHtml(field.label)}</label><select id="${id}" onchange="bcApplyFilters('${tabKey}')"><option value="">Semua</option>${field.options.map(o => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('')}</select></div>`;
  }
  if (field.type === 'date') {
    return `<div class="bc-filter-field"><label>${escapeHtml(field.label)}</label><input type="date" id="${id}" onchange="bcApplyFilters('${tabKey}')"></div>`;
  }
  return `<div class="bc-filter-field bc-filter-field-search"><label>${escapeHtml(field.label)}</label><input type="text" id="${id}" placeholder="${escapeHtml(field.placeholder || '')}" oninput="bcApplyFilters('${tabKey}')"></div>`;
}

function bcFilterBarHtml(tabKey, fields) {
  if (!fields || !fields.length) return '';
  return `<div class="bc-filters">${fields.map(f => bcFilterFieldHtml(tabKey, f)).join('')}</div>`;
}

function bcApplyFilters(tabKey) {
  const def = BC_TAB_DEFS[tabKey];
  let rows = BC_PEN_STATE.rows.map(def.enrich);
  (def.filters || []).forEach(f => {
    const el = document.getElementById(`bcFilter_${tabKey}_${f.key}`);
    const val = el ? el.value.trim() : '';
    if (val) rows = rows.filter(r => f.match(r, val));
  });
  if (def.sort) rows = rows.slice().sort(def.sort);
  BC_PEN_STATE.filtered = rows;
  const mount = document.getElementById('bcTableMount');
  if (mount) mount.innerHTML = bcTableHtml(def.columns, rows, { onRowClick: def.onRowClick, emptyText: def.emptyText });
}

// --- Document Preview/Unduh, scoped per-row (each Penelitian row can belong to a
// different Shipper, so this can't use the single global MASTER_VIEW_CUSTOMER_ID
// scopedUrl() relies on — see docs/adr/0011). Reuses bookingOrder.js's file routes,
// since form_3d/barge file references point at the same upload directory. ---
function bcDocFileUrl(storedFilename, originalName, customerId, preview) {
  let url = `${BO_API_BASE}/file/${storedFilename}${preview ? '/preview' : ''}?customerId=${customerId}`;
  if (originalName) url += `&name=${encodeURIComponent(originalName)}`;
  return url;
}

function bcDocPreviewDownloadHtml(storedFilename, originalName, customerId, label) {
  if (!storedFilename) return `<span class="bo-empty-cell">${label || 'Belum ada dokumen'}</span>`;
  const canPreview = boFileIsInlinePreviewable(originalName || storedFilename);
  return `
    <div class="bc-doc-actions">
      ${canPreview ? `<button type="button" class="bor-btn bor-btn-outline" onclick="event.stopPropagation(); bcOpenDocPreview('${escapeJsStr(storedFilename)}', '${escapeJsStr(originalName || '')}', ${customerId})">Preview</button>` : ''}
      <a class="bor-btn bor-btn-outline" href="${withToken(bcDocFileUrl(storedFilename, originalName, customerId, false))}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Unduh</a>
    </div>
  `;
}

function bcOpenDocPreview(storedFilename, originalName, customerId) {
  const url = withToken(bcDocFileUrl(storedFilename, originalName, customerId, true));
  const overlay = document.createElement('div');
  overlay.className = 'master-chat-decision-overlay';
  overlay.id = 'bcDocPreviewOverlay';
  overlay.onclick = (e) => { if (e.target === overlay) bcCloseDocPreview(); };
  overlay.innerHTML = `
    <div class="modal-card pc-modal-card master-chat-decision-card">
      <div class="doc-preview-head">
        <h2>${escapeHtml(originalName || storedFilename)}</h2>
        <button class="doc-preview-close" onclick="bcCloseDocPreview()" title="Tutup">&times;</button>
      </div>
      <div class="pc-modal-body">
        <div class="pc-modal-preview pc-modal-preview-visible"><iframe src="${url}"></iframe></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}
function bcCloseDocPreview() { document.getElementById('bcDocPreviewOverlay')?.remove(); }

// --- Percakapan — reuses the Booking Order's own wire format/endpoints
// (borChatMessagesHtml, POST /:bookNumber/chat) exactly as masterChat.js does,
// scoped per-row by customerId instead of the global MASTER_VIEW_CUSTOMER_ID. ---
async function bcFetchBookingOrder(bookNumber, customerId) {
  const res = await apiFetch(`${BO_API_BASE}?customerId=${customerId}`);
  if (!res.ok) throw new Error(`API ${res.status}`);
  const rows = await res.json();
  return rows.find(r => r.bookNumber === bookNumber) || null;
}

function bcChatCardHtml(bo) {
  const messages = (bo && bo.review && bo.review.chatMessages) || [];
  return `
    <div class="bc-detail-chat-card">
      <div class="bc-detail-doc-title">Percakapan</div>
      <div class="bor-chat-list" id="bcChatMessages">${bo ? borChatMessagesHtml(messages, bo.chatRead) : '<div class="bor-chat-empty">Gagal memuat percakapan.</div>'}</div>
      <div class="bor-chat-input-row">
        <input type="text" id="bcChatInput" placeholder="Tulis pesan..." onkeydown="if (event.key === 'Enter') bcChatSend()">
        <button type="button" class="bor-btn bor-btn-solid" onclick="bcChatSend()">Kirim</button>
      </div>
    </div>
  `;
}

async function bcChatSend() {
  const state = BC_PEN_STATE.detail;
  if (!state || !state.bo) return;
  const input = document.getElementById('bcChatInput');
  const text = (input ? input.value : '').trim();
  if (!text) return;
  try {
    const res = await apiFetch(`${BO_API_BASE}/${encodeURIComponent(state.row.bookNumber)}/chat?customerId=${state.row.customerId}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, source: 'pengawasan' }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const { chatMessages } = await res.json();
    state.bo.review = state.bo.review || {};
    state.bo.review.chatMessages = chatMessages;
    const listEl = document.getElementById('bcChatMessages');
    if (listEl) { listEl.innerHTML = borChatMessagesHtml(chatMessages, state.bo.chatRead); listEl.scrollTop = listEl.scrollHeight; }
    if (input) input.value = '';
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengirim pesan: ' + err.message);
  }
}

// --- Informasi Utama / Dokumen Pendukung — shared by Tab 1 and Tab 2's "Detail MV",
// read entirely off the fetched Booking Order (`bo`), not the Penelitian row, so it
// works the same regardless of which tab opened it. ---
function bcInfoField(label, value) {
  const shown = (value !== null && value !== undefined && value !== '') ? escapeHtml(String(value)) : '<span class="bo-empty-cell">-</span>';
  return `<div class="ci-field"><label>${escapeHtml(label)}</label><div class="bc-readonly-value">${shown}</div></div>`;
}

function bcInformasiUtamaHtml(bo) {
  const d = (bo && bo.detail) || {};
  return `<div class="ci-grid">
    ${bcInfoField('Nama Vessel', bo ? bo.vessel : null)}
    ${bcInfoField('Book Order', bo ? bo.bookNumber : null)}
    ${bcInfoField('Buyer', d.buyer)}
    ${bcInfoField('Jenis Vessel', bo ? bo.vesselType : null)}
    ${bcInfoField('Jenis Muatan', d.payloadType)}
    ${bcInfoField('Jenis Pemuatan (Scope of Work)', d.scopeOfWork)}
    ${bcInfoField('Rencana Jumlah Cargo (MT)', d.stowagePlan)}
    ${bcInfoField('Estimasi Ekspor (ETD)', d.etd)}
    ${bcInfoField('Last Port', d.loadingPoint)}
    ${bcInfoField('Destination Port', d.destinationPort)}
    ${bcInfoField('Destination Port Code', d.destinationPortCode)}
  </div>`;
}

function bcDokumenPendukungHtml(bo) {
  const sis = (bo && bo.review && bo.review.shippingInstructions) || [];
  if (!sis.length) return `<div class="bo-empty-cell">Tidak ada dokumen pendukung.</div>`;
  return `
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead><tr><th>No</th><th>Shipping Instruction</th><th>Consigning Party</th><th>Notify Party</th><th>Dokumen</th></tr></thead>
        <tbody>
          ${sis.map((s, i) => `
            <tr>
              <td>${i + 1}</td>
              <td>${escapeHtml(s.value || '-')}</td>
              <td>${escapeHtml(s.consignee || '-')}</td>
              <td>${escapeHtml(s.notifyParty || '-')}</td>
              <td>${bcDocPreviewDownloadHtml(s.storedFilename, s.fileName, BC_PEN_STATE.detail.row.customerId)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function bcSetDetailSubTab(sub, btnEl) {
  BC_PEN_STATE.detail.subTab = sub;
  document.querySelectorAll('#bcDetailMount .bc-subtab-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const bodyEl = document.getElementById('bcSubtabBody');
  if (bodyEl) bodyEl.innerHTML = sub === 'utama' ? bcInformasiUtamaHtml(BC_PEN_STATE.detail.bo) : bcDokumenPendukungHtml(BC_PEN_STATE.detail.bo);
}

function bcCloseDetail() {
  BC_PEN_STATE.detail = null;
  const mount = document.getElementById('bcDetailMount');
  if (mount) mount.innerHTML = '';
}

// Detail panel shared by Tab 1 (row click) and Tab 2 ("Detail MV" Aksi) — Informasi
// Utama / Dokumen Pendukung on the left, the Form 3D document and Percakapan on the right.
async function bcOpenMvDetail(i, tabKey) {
  const row = BC_PEN_STATE.filtered[i];
  BC_PEN_STATE.detail = { tabKey, row, subTab: 'utama', bo: null };
  const mount = document.getElementById('bcDetailMount');
  mount.innerHTML = `<div class="placeholder-box">Memuat detail…</div>`;
  try {
    BC_PEN_STATE.detail.bo = await bcFetchBookingOrder(row.bookNumber, row.customerId);
  } catch (err) {
    if (err.message === 'unauthorized') return;
  }
  mount.innerHTML = bcMvDetailHtml();
}

function bcMvDetailHtml() {
  const { row, subTab, bo } = BC_PEN_STATE.detail;
  return `
    <div class="bo-card bc-detail-card">
      <div class="bc-detail-head">
        <h3>Detail Penelitian &mdash; ${escapeHtml(row.vessel)} <span class="bc-detail-sub">${escapeHtml(row.formNumber)}</span></h3>
        <button class="doc-preview-close" onclick="bcCloseDetail()" title="Tutup">&times;</button>
      </div>
      <div class="bc-detail-layout">
        <div class="bc-detail-left">
          <div class="bc-subtab-bar">
            <button type="button" class="bc-subtab-btn ${subTab === 'utama' ? 'active' : ''}" onclick="bcSetDetailSubTab('utama', this)">Informasi Utama</button>
            <button type="button" class="bc-subtab-btn ${subTab === 'dokumen' ? 'active' : ''}" onclick="bcSetDetailSubTab('dokumen', this)">Dokumen Pendukung</button>
          </div>
          <div class="bc-subtab-body" id="bcSubtabBody">${subTab === 'utama' ? bcInformasiUtamaHtml(bo) : bcDokumenPendukungHtml(bo)}</div>
        </div>
        <div class="bc-detail-right">
          <div class="bc-detail-doc-card">
            <div class="bc-detail-doc-title">Dokumen Form3D</div>
            ${bcDocPreviewDownloadHtml(row.storedFilename, row.originalFilename, row.customerId)}
          </div>
          ${bcChatCardHtml(bo)}
        </div>
      </div>
    </div>
  `;
}

// --- Aksi (writes go through requireMasterSupervisionWrite server-side, ADR-0008) ---
async function bcPostAction(url, body) {
  const res = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
  return res.json();
}

// --- Page shell ------------------------------------------------------------------

function bcTabBarHtml() {
  return BC_TABS.map(t => `<button type="button" class="bc-tab-btn ${BC_PEN_STATE.activeTab === t.key ? 'active' : ''}" onclick="bcPenelitianSwitchTab('${t.key}')">${escapeHtml(t.label)}</button>`).join('');
}

function bcTabShellHtml(tabKey) {
  const def = BC_TAB_DEFS[tabKey];
  return `
    <div class="bo-card">
      <div class="bc-tab-banner">${def.banner}</div>
      ${def.sortNote ? `<div class="bc-sort-note">${def.sortNote}</div>` : ''}
      ${bcFilterBarHtml(tabKey, def.filters)}
    </div>
    <div id="bcTableMount"></div>
    <div id="bcDetailMount"></div>
  `;
}

async function bcPenelitianSwitchTab(tabKey) {
  BC_PEN_STATE.activeTab = tabKey;
  BC_PEN_STATE.detail = null;
  const barEl = document.getElementById('bcTabBar');
  if (barEl) barEl.innerHTML = bcTabBarHtml();
  const bodyEl = document.getElementById('bcTabBody');
  if (!bodyEl) return;
  bodyEl.innerHTML = `<div class="placeholder-box">Memuat…</div>`;
  try {
    const res = await apiFetch(`${BC_PEN_API}/${tabKey}`);
    if (!res.ok) throw new Error(`API ${res.status}`);
    BC_PEN_STATE.rows = await res.json();
    const def = BC_TAB_DEFS[tabKey];
    if (def.prepareFilters) def.prepareFilters(BC_PEN_STATE.rows);
    bodyEl.innerHTML = bcTabShellHtml(tabKey);
    Object.entries(BC_PEN_STATE.presetFilters || {}).forEach(([key, val]) => {
      const el = document.getElementById(`bcFilter_${tabKey}_${key}`);
      if (el) el.value = val;
    });
    BC_PEN_STATE.presetFilters = null;
    bcApplyFilters(tabKey);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    bodyEl.innerHTML = `<div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function renderBeaCukaiPenelitian(container, tabHint) {
  masterSetActiveNav('bea-cukai-penelitian');
  BC_PEN_STATE.activeTab = tabHint === 'vessel' ? 'tab4' : tabHint === 'butuhRespon' ? 'tab5' : 'tab1';
  // Card 4's to-do entry point lands on Tab 5 pre-filtered to what still needs a response.
  BC_PEN_STATE.presetFilters = tabHint === 'butuhRespon' ? { status: 'MENUNGGU_RESPON_PETUGAS' } : null;
  BC_PEN_STATE.detail = null;
  container.innerHTML = `
    <div class="page-head">
      <h1>Penelitian</h1>
      <div class="breadcrumb">Master <span class="current">/ Pengawasan Pabean / Penelitian</span></div>
    </div>
    <div class="bc-tabbar" id="bcTabBar">${bcTabBarHtml()}</div>
    <div id="bcTabBody"><div class="placeholder-box">Memuat…</div></div>
  `;
  bcPenelitianSwitchTab(BC_PEN_STATE.activeTab);
}

// --- Tab 1 — Detail Penelitian Pemasukan Mother Vessel --------------------------------
// MVs notified to the Kawasan Pabean whose Form 3D (the KP-entry gate) isn't approved yet.

const BC_TAB1_DEF = {
  banner: 'Daftar Mother Vessel yang sudah dinotifikasi masuk Kawasan Pabean, namun Form 3D-nya belum disetujui Petugas Dinas Luar.',
  filters: [
    { key: 'from', type: 'date', label: 'Perkiraan Ekspor Dari', match: (r, v) => !r.etdDate || r.etdDate >= v },
    { key: 'to', type: 'date', label: 'Perkiraan Ekspor Sampai', match: (r, v) => !r.etdDate || r.etdDate <= v },
    { key: 'status', type: 'select', label: 'Status', options: ['PROSES_PENELITIAN', 'KONFIRMASI', 'PENELITIAN_KEMBALI'], match: (r, v) => r.status === v },
    { key: 'q', type: 'text', label: 'Cari', placeholder: 'Vessel, Form3D, Book Order...', match: (r, v) => bcRowSearchText(r).includes(v.toLowerCase()) },
  ],
  // Negara Tujuan (Destination Country) filter/column dropped per the customer's field
  // changes — commercial detail a regulator has no need for. The column stays on the
  // Booking Order form/table; only this Bea Cukai supervision screen hides it.
  enrich(r) {
    return {
      ...r,
      etdDate: bcNormalizeDateForFilter(r.etd),
    };
  },
  onRowClick: 'bcTab1RowClick',
  columns: [
    { label: 'No', render: (r, i) => i + 1 },
    { label: 'Nama Vessel', render: r => escapeHtml(r.vessel || '-') },
    { label: 'No. Voyage', render: () => '<span class="bo-empty-cell">-</span>' },
    { label: 'Book Order', render: r => escapeHtml(r.bookNumber || '-') },
    { label: 'Nama Eksportir', render: r => escapeHtml(r.eksportir || '-') },
    { label: 'NPWP', render: r => escapeHtml(r.npwp || '-') },
    { label: 'Nama Buyer', render: r => escapeHtml(r.buyer || '-') },
    { label: 'Jenis Vessel', render: r => escapeHtml(r.vesselType || '-') },
    { label: 'Jenis Pemuatan', render: r => escapeHtml(r.scopeOfWork || '-') },
    { label: 'Rencana Jumlah Cargo (MT)', render: r => r.stowagePlan ? bcThousands(r.stowagePlan) : '<span class="bo-empty-cell">-</span>' },
    { label: 'Rencana Jumlah Tongkang', render: r => r.rencanaTongkang != null ? r.rencanaTongkang : '<span class="bo-empty-cell">-</span>' },
    { label: 'Jenis Muatan/Barang', render: r => escapeHtml(r.payloadType || '-') },
    { label: 'Tgl. Perkiraan Ekspor', render: r => r.etdDate ? bcFormatDate(r.etdDate) : '<span class="bo-empty-cell">-</span>' },
    { label: 'No. Form3D', render: r => escapeHtml(r.formNumber) },
    { label: 'Dokumen Form3D', render: r => bcDocPreviewDownloadHtml(r.storedFilename, r.originalFilename, r.customerId) },
    { label: 'Status', render: r => bcStatusPillHtml(r.status) },
    { label: 'Aksi', render: r => `
      <div class="bc-aksi-group">
        <button type="button" class="bor-btn bor-btn-solid" onclick="event.stopPropagation(); bcTab1Decide(${r.form3dId}, 'DISETUJUI')">Approve</button>
        <button type="button" class="bor-btn bor-btn-danger-outline" onclick="event.stopPropagation(); bcTab1Decide(${r.form3dId}, 'DITOLAK')">Tolak</button>
      </div>
    ` },
  ],
};

// r.etd is either etd_dt (real DATETIME, arrives as an ISO string once JSON-serialized)
// or, only for orders saved before ADR-0009's DATETIME mirrors existed, the legacy
// dd-MM-yyyy string the Shipper typed — normalize both to YYYY-MM-DD so the date-range
// filter (which compares against an <input type="date"> value) works for either.
function bcNormalizeDateForFilter(v) {
  if (!v) return null;
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const legacy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
  if (legacy) return `${legacy[3]}-${legacy[2]}-${legacy[1]}`;
  return null;
}

function bcRowSearchText(r) {
  return [r.vessel, r.formNumber, r.bookNumber, r.buyer].filter(Boolean).join(' ').toLowerCase();
}

function bcThousands(n) {
  return Number(n).toLocaleString('id-ID');
}

function bcTab1RowClick(i) { bcOpenMvDetail(i, 'tab1'); }

async function bcTab1Decide(form3dId, decision) {
  let note;
  if (decision === 'DITOLAK') {
    // The reason goes to the Booking Order's Percakapan thread (tagged pengawasan) so the
    // Shipper sees why — see the entry-decision route.
    note = await promptReason('Tolak masuk Kawasan Pabean untuk Form 3D ini?\nTulis alasan penolakan — akan dikirim ke Percakapan Booking Order.', {
      placeholder: 'Alasan penolakan...', okLabel: 'Tolak & Kirim', requiredMessage: 'Alasan penolakan wajib diisi.',
    });
    if (note === null) return;
  } else if (!(await confirm('Yakin menyetujui masuk Kawasan Pabean untuk Form 3D ini?'))) return;
  try {
    await bcPostAction(`${BC_PEN_API}/form3d/${form3dId}/entry-decision`, { decision, note });
    await bcPenelitianSwitchTab('tab1');
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal memproses keputusan: ' + err.message);
  }
}

// --- Tab 2 — Daftar Mother Vessel Waiting for Cargo -----------------------------------
// Form 3D approved (entered KP), cargo not yet arrived. Its one Aksi is Izin Muat
// (docs/adr/0015), enabled once at least one barge is attached (ADR-0017); "Detail MV" reuses
// Tab 1's detail panel, since it's the same MV entry record later in its life.

const BC_STATUS_KENDALA_LABEL = {
  MENUNGGU_KARGO: 'Menunggu Kargo',
  SIAP_IZIN_MUAT: 'Siap Izin Muat',
};

const BC_TAB2_DEF = {
  banner: 'Mother Vessel yang Form 3D-nya sudah disetujui dan sudah masuk Kawasan Pabean, namun kargo belum tiba (belum ada tongkang).',
  sortNote: 'Diurutkan otomatis: Usia Masuk KP (Waktu Tunggu) terlama lebih dulu.',
  filters: [],
  enrich(r) { return r; },
  // Backend already orders oldest-first (masuk_kp_at ASC); re-affirm it here so the
  // sort survives client-side re-enrichment regardless of API row order.
  sort: (a, b) => new Date(a.masukKpAt) - new Date(b.masukKpAt),
  onRowClick: null,
  columns: [
    { label: 'No', render: (r, i) => i + 1 },
    { label: 'Nama Vessel', render: r => escapeHtml(r.vessel || '-') },
    { label: 'No. Voyage', render: () => '<span class="bo-empty-cell">-</span>' },
    { label: 'Usia Masuk KP (Waktu Tunggu)', render: r => `<span class="bc-usia-chip">${r.usiaMasukKP ? formatDurationIDClient(r.usiaMasukKP) : '-'}</span>` },
    { label: 'Tanggal Masuk KP', render: r => bcFormatDateTime(r.masukKpAt) },
    { label: 'Status Kendala', render: r => `<span class="bc-pill ${r.statusKendala === 'SIAP_IZIN_MUAT' ? 'bc-pill-ok' : 'bc-pill-warn'}">${escapeHtml(BC_STATUS_KENDALA_LABEL[r.statusKendala] || r.statusKendala)}</span>` },
    { label: 'Dokumen Form3D', render: r => bcDocPreviewDownloadHtml(r.storedFilename, r.originalFilename, r.customerId) },
    { label: 'Aksi', render: (r, i) => `
      <div class="bc-aksi-group">
        ${bcIzinMuatButtonHtml(r)}
        <button type="button" class="bor-btn bor-btn-outline" onclick="bcOpenMvDetail(${i}, 'tab2')">Detail MV</button>
      </div>
    ` },
  ],
};

function bcIzinMuatButtonHtml(r) {
  const ready = r.statusKendala === 'SIAP_IZIN_MUAT';
  const title = ready ? 'Setujui Izin Muat — pemuatan dimulai' : (BC_STATUS_KENDALA_LABEL[r.statusKendala] || r.statusKendala);
  return `<button type="button" class="bor-btn bor-btn-solid" title="${escapeHtml(title)}" ${ready ? '' : 'disabled'} onclick="event.stopPropagation(); bcTab2IzinMuat(${r.form3dId})">Izin Muat</button>`;
}

async function bcTab2IzinMuat(form3dId) {
  if (!(await confirm('Setujui Izin Muat untuk Form 3D ini? Pemuatan tercatat dimulai sekarang.'))) return;
  try {
    await bcPostAction(`${BC_PEN_API}/form3d/${form3dId}/izin-muat`, {});
    await bcPenelitianSwitchTab('tab2');
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menyetujui Izin Muat: ' + err.message);
  }
}

// { days, hours } -> "5 Hari 12 Jam" — same shape/format bcMetrics.formatDurationID
// produces server-side; duplicated client-side (no shared module between front/back
// in this vanilla-JS build) rather than round-tripping a pre-formatted string, so the
// chip can restyle independently of the API payload.
function formatDurationIDClient(d) {
  if (!d) return null;
  return `${d.days} Hari ${d.hours} Jam`;
}

// --- Tab 4/5 — Daftar Mother Vessel (Selesai) Proses Pemuatan -------------------------
// A join of MV data (Tab 1's columns) and loading data on Form 3D, not a copy — the
// backend's TAB4_5_SELECT does the join; here the first N columns are literally Tab 1's
// own column defs, reused, with only Status/Aksi swapped for the loading-completion gate.

const BC_TAB1_LIKE_COLUMNS = BC_TAB1_DEF.columns.slice(0, -2); // drop Tab 1's own Status/Aksi

function bcDateOnly(dt) {
  if (!dt) return '-';
  const d = new Date(dt);
  return isNaN(d.getTime()) ? '-' : bcFormatDate(d);
}
function bcTimeOnly(dt) {
  if (!dt) return '-';
  const d = new Date(dt);
  return isNaN(d.getTime()) ? '-' : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function bcDokumenPelengkapCellHtml(r) {
  const dp = r.dokumenPelengkap || {};
  if (!dp.timeSheet) return `<span class="bo-empty-cell">Belum Submit Dokap</span>`;
  return `<button type="button" class="bor-btn bor-btn-outline" onclick="event.stopPropagation(); bcOpenDokumenPelengkap(${r.form3dId})">Unduh</button>`;
}

function bcOpenDokumenPelengkap(form3dId) {
  const r = BC_PEN_STATE.filtered.find(x => x.form3dId === form3dId);
  if (!r) return;
  const items = [
    ['Time Sheet', r.dokumenPelengkap.timeSheet],
  ];
  const overlay = document.createElement('div');
  overlay.className = 'master-chat-decision-overlay';
  overlay.id = 'bcDocPreviewOverlay';
  overlay.onclick = (e) => { if (e.target === overlay) bcCloseDocPreview(); };
  overlay.innerHTML = `
    <div class="modal-card pc-modal-card master-chat-decision-card">
      <div class="doc-preview-head">
        <h2>Dokumen Pelengkap</h2>
        <button class="doc-preview-close" onclick="bcCloseDocPreview()" title="Tutup">&times;</button>
      </div>
      <div class="pc-modal-body">
        <div class="ci-grid" style="grid-template-columns:1fr;">
          ${items.map(([label, doc]) => `
            <div class="ci-field">
              <label>${escapeHtml(label)}</label>
              ${doc ? bcDocPreviewDownloadHtml(doc.stored, doc.original, r.customerId) : '<span class="bo-empty-cell">Belum diunggah</span>'}
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

// Which Aksi buttons make sense from each derived status — a Form 3D can only move to
// the neighboring states in the customs research cycle, not skip around it.
const BC_MUAT_AKSI_BY_STATUS = {
  MENUNGGU_RESPON_PETUGAS: [['Teliti', 'PROSES_PENELITIAN']],
  PROSES_PENELITIAN: [['Konfirmasi', 'KONFIRMASI'], ['Kembalikan', 'PENELITIAN_KEMBALI'], ['Approve', 'DISETUJUI']],
  KONFIRMASI: [['Approve', 'DISETUJUI'], ['Kembalikan', 'PENELITIAN_KEMBALI']],
  PENELITIAN_KEMBALI: [['Teliti', 'PROSES_PENELITIAN']],
};

// Loading-completion research runs in Tab 5, after Selesai Muat (docs/adr/0015) —
// the Time Sheet can't be complete while loading is still going on.
function bcMuatResearchAksiHtml(r) {
  const actions = BC_MUAT_AKSI_BY_STATUS[r.status];
  if (!actions) return '<span class="bo-empty-cell">-</span>';
  return `<div class="bc-aksi-group">${actions.map(([label, status]) => {
    const cls = status === 'DISETUJUI' ? 'bor-btn-solid' : status === 'PENELITIAN_KEMBALI' ? 'bor-btn-danger-outline' : 'bor-btn-outline';
    return `<button type="button" class="bor-btn ${cls}" onclick="event.stopPropagation(); bcTab4Decide(${r.form3dId}, '${status}')">${label}</button>`;
  }).join('')}</div>`;
}

async function bcTab4Decide(form3dId, status) {
  if (!(await confirm(`Yakin mengubah status penelitian pemuatan menjadi "${BC_MUAT_STATUS_LABELS[status].label}"?`))) return;
  try {
    await bcPostAction(`${BC_PEN_API}/form3d/${form3dId}/muat-decision`, { status });
    await bcPenelitianSwitchTab(BC_PEN_STATE.activeTab);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal memproses keputusan: ' + err.message);
  }
}

const BC_TAB4_EXTRA_COLUMNS = [
  { label: 'Dokumen Pelengkap', render: r => bcDokumenPelengkapCellHtml(r) },
  { label: 'Nama Tongkang (Rekap)', render: r => escapeHtml(r.namaTongkangRekap || '-') },
  { label: 'Nama Tug Boat (Rekap)', render: r => escapeHtml(r.namaTugBoatRekap || '-') },
  { label: 'Jml. Tongkang Final', render: r => r.jmlTongkangFinal || '<span class="bo-empty-cell">-</span>' },
  { label: 'Jml. Muatan Per Tongkang', render: r => r.jmlMuatanPerTongkang != null ? bcThousands(r.jmlMuatanPerTongkang) : '<span class="bo-empty-cell">-</span>' },
  { label: 'Jml. Kargo Final', render: r => r.jmlKargoFinal != null ? bcThousands(r.jmlKargoFinal) : '<span class="bo-empty-cell">-</span>' },
  { label: 'Tgl. Mulai Muat', render: r => bcDateOnly(r.mulaiMuatAt) },
  { label: 'Jam Mulai', render: r => bcTimeOnly(r.mulaiMuatAt) },
  { label: 'Tgl. Selesai Muat', render: r => bcDateOnly(r.selesaiMuatAt) },
  { label: 'Jam Selesai', render: r => bcTimeOnly(r.selesaiMuatAt) },
  { label: 'Dokumen LS', render: r => r.dokumenLs ? bcDocPreviewDownloadHtml(r.dokumenLs.stored, r.dokumenLs.original, r.customerId) : '<span class="bo-empty-cell">-</span>' },
];

const BC_TAB4_DEF = {
  banner: 'Mother Vessel yang sedang dalam proses pemuatan — gabungan data Mother Vessel (Tab 1) dan data pemuatan, tergabung melalui No. Form3D.',
  filters: [
    { key: 'status', type: 'select', label: 'Status', options: Object.keys(BC_MUAT_STATUS_LABELS), match: (r, v) => r.status === v },
    { key: 'q', type: 'text', label: 'Cari', placeholder: 'Vessel, Form3D, Book Order...', match: (r, v) => bcRowSearchText(r).includes(v.toLowerCase()) },
  ],
  enrich: BC_TAB1_DEF.enrich,
  onRowClick: null,
  columns: [
    ...BC_TAB1_LIKE_COLUMNS,
    ...BC_TAB4_EXTRA_COLUMNS,
    { label: 'Status', render: r => bcMuatStatusPillHtml(r.status) },
    { label: 'Aksi', render: r => bcSelesaiMuatButtonHtml(r.bookingOrderId, r.vessel) },
  ],
};

// --- Tab 5 — Daftar Mother Vessel Selesai Proses Pemuatan -----------------------------
// Same shape as Tab 4 plus Durasi Pemuatan. Loading-completion research happens here
// (docs/adr/0015): real research status + Aksi, "Selesai" only once approved. Every
// row stays listed — this is also Laporan report 2's row source.

const BC_TAB5_DEF = {
  banner: 'Mother Vessel yang sudah selesai proses pemuatan. Daftar ini adalah sumber data untuk Laporan MV Selesai Pemuatan.',
  filters: [
    { key: 'status', type: 'select', label: 'Status', options: ['BELUM_SUBMIT_DOKAP', 'MENUNGGU_RESPON_PETUGAS', 'PROSES_PENELITIAN', 'KONFIRMASI', 'PENELITIAN_KEMBALI', 'SELESAI'], match: (r, v) => r.status === v },
    { key: 'q', type: 'text', label: 'Cari', placeholder: 'Vessel, Form3D, Book Order...', match: (r, v) => bcRowSearchText(r).includes(v.toLowerCase()) },
  ],
  enrich: BC_TAB1_DEF.enrich,
  sort: (a, b) => new Date(b.selesaiMuatAt) - new Date(a.selesaiMuatAt),
  onRowClick: null,
  columns: [
    ...BC_TAB1_LIKE_COLUMNS,
    ...BC_TAB4_EXTRA_COLUMNS,
    { label: 'Durasi Pemuatan', render: r => r.durasiPemuatanLabel ? `<span class="bc-usia-chip">${escapeHtml(r.durasiPemuatanLabel)}</span>` : '<span class="bo-empty-cell">-</span>' },
    { label: 'Status', render: r => bcMuatStatusPillHtml(r.status) },
    { label: 'Aksi', render: r => bcMuatResearchAksiHtml(r) },
  ],
};

const BC_TAB_DEFS = { tab1: BC_TAB1_DEF, tab2: BC_TAB2_DEF, tab4: BC_TAB4_DEF, tab5: BC_TAB5_DEF };

// =====================================================================================
// Laporan — one shared Tanggal Pelaksanaan Mulai..Selesai window (whole days, both
// dates inclusive; no hour boundary), three reports each
// previewing on screen and exporting to XLSX/PDF (docs/adr/0011's Tab 5 is report 2's
// row source; report 3's exact 8 columns come from the customer's deck, slide 16).
// Columns with no real source yet (MV No. Voyage) stay in the layout and render "-"
// (ADR-0014).
// =====================================================================================

const BC_LAP_API = BC_API + '/laporan';

function bcLapCellHtml(col, r, i) {
  return escapeHtml(col.get(r, i));
}

const BC_LAP_REPORTS = [
  {
    key: 'mv-masuk', label: 'Pemasukan Mother Vessel', endpoint: 'mv-masuk',
    filenameBase: 'laporan-pemasukan-mother-vessel',
    emptyText: 'Tidak ada Mother Vessel masuk Kawasan Pabean pada rentang ini.',
    columns: [
      { label: 'No.', get: (r, i) => String(i + 1) },
      { label: 'Nama Vessel', get: r => r.vessel || '-' },
      { label: 'No. Form3D', get: r => r.formNumber || '-' },
      { label: 'Book Order', get: r => r.bookNumber || '-' },
      { label: 'Nama Eksportir', get: r => r.eksportir || '-' },
      { label: 'NPWP', get: r => r.npwp || '-' },
      { label: 'Nama Buyer', get: r => r.buyer || '-' },
      { label: 'Jenis Vessel', get: r => r.vesselType || '-' },
      { label: 'Jenis Muatan', get: r => r.payloadType || '-' },
      { label: 'Rencana Jumlah Cargo (MT)', get: r => r.stowagePlan ? bcThousands(r.stowagePlan) : '-' },
      { label: 'Tgl. Masuk KP', get: r => bcDateOnly(r.masukKpAt) },
      { label: 'Jam Masuk KP', get: r => bcTimeOnly(r.masukKpAt) },
    ],
  },
  {
    key: 'mv-selesai', label: 'MV Selesai Pemuatan', endpoint: 'mv-selesai',
    filenameBase: 'laporan-mv-selesai-pemuatan',
    emptyText: 'Tidak ada Mother Vessel selesai pemuatan pada rentang ini.',
    columns: [
      { label: 'No.', get: (r, i) => String(i + 1) },
      { label: 'Nama Vessel', get: r => r.vessel || '-' },
      { label: 'No. Voyage', get: () => '-' },
      { label: 'Book Order', get: r => r.bookNumber || '-' },
      { label: 'Nama Eksportir', get: r => r.eksportir || '-' },
      { label: 'NPWP', get: r => r.npwp || '-' },
      { label: 'Nama Buyer', get: r => r.buyer || '-' },
      { label: 'Jenis Vessel', get: r => r.vesselType || '-' },
      { label: 'Jenis Pemuatan', get: r => r.scopeOfWork || '-' },
      { label: 'Rencana Jumlah Cargo (MT)', get: r => r.stowagePlan ? bcThousands(r.stowagePlan) : '-' },
      { label: 'Rencana Jumlah Tongkang', get: r => r.rencanaTongkang != null ? String(r.rencanaTongkang) : '-' },
      { label: 'Jenis Muatan', get: r => r.payloadType || '-' },
      { label: 'No. Form3D', get: r => r.formNumber || '-' },
      { label: 'Nama Tongkang (Rekap)', get: r => r.namaTongkangRekap || '-' },
      { label: 'Nama Tug Boat (Rekap)', get: r => r.namaTugBoatRekap || '-' },
      { label: 'Jml. Tongkang Final', get: r => r.jmlTongkangFinal != null ? String(r.jmlTongkangFinal) : '-' },
      { label: 'Jml. Muatan Per Tongkang', get: r => r.jmlMuatanPerTongkang != null ? bcThousands(r.jmlMuatanPerTongkang) : '-' },
      { label: 'Jml. Kargo Final', get: r => r.jmlKargoFinal != null ? bcThousands(r.jmlKargoFinal) : '-' },
      { label: 'Tgl. Mulai Muat', get: r => bcDateOnly(r.mulaiMuatAt) },
      { label: 'Jam Mulai', get: r => bcTimeOnly(r.mulaiMuatAt) },
      { label: 'Tgl. Selesai Muat', get: r => bcDateOnly(r.selesaiMuatAt) },
      { label: 'Jam Selesai', get: r => bcTimeOnly(r.selesaiMuatAt) },
      { label: 'Durasi Pemuatan', get: r => r.durasiPemuatanLabel || '-' },
    ],
  },
  {
    key: 'ikhtisar', label: 'Ikhtisar Kegiatan Pengawasan Pemuatan', endpoint: 'ikhtisar',
    filenameBase: 'ikhtisar-kegiatan-pengawasan-pemuatan',
    emptyText: 'Tidak ada kegiatan pemuatan pada rentang ini.',
    // Exactly the 8 columns from the customer's deck (slide 16) — nothing more.
    // TODO(bc_level): see the matching TODO on backend/routes/beaCukai.js's
    // /laporan/ikhtisar — P2-only columns (cargo/tonnage, buyer, NPWP) get added
    // here as a column-list filter once bc_level exists, not a rewrite.
    columns: [
      { label: 'No.', get: (r, i) => String(i + 1) },
      { label: 'Eksportir', get: r => r.eksportir || '-' },
      { label: 'Sarana Pengangkut', get: r => r.vessel || '-' },
      { label: 'Jenis Vessel', get: r => r.vesselType || '-' },
      { label: 'Mulai Muat', get: r => bcDateOnly(r.mulaiMuatAt) },
      { label: 'Jam Mulai Muat', get: r => bcTimeOnly(r.mulaiMuatAt) },
      { label: 'Selesai Muat', get: r => r.selesaiMuatAt ? bcDateOnly(r.selesaiMuatAt) : 'Process Loading' },
      { label: 'Jam Selesai Muat', get: r => r.selesaiMuatAt ? bcTimeOnly(r.selesaiMuatAt) : '-' },
    ],
  },
];

const BC_LAP_STATE = { activeReport: 'mv-masuk', from: null, to: null, rows: [] };

function bcLapTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function bcLapFilterBarHtml() {
  return `
    <div class="bo-card">
      <div class="bc-filters">
        <div class="bc-filter-field">
          <label>Tanggal Pelaksanaan Mulai</label>
          <input type="date" id="bcLapDateFrom" value="${BC_LAP_STATE.from || ''}">
        </div>
        <div class="bc-filter-field">
          <label>Tanggal Pelaksanaan Selesai</label>
          <input type="date" id="bcLapDateTo" value="${BC_LAP_STATE.to || ''}">
        </div>
        <div class="bc-filter-field">
          <label>&nbsp;</label>
          <button type="button" class="bor-btn bor-btn-solid" onclick="bcLapApply()">Tampilkan</button>
        </div>
      </div>
      <div id="bcLapFilterError" class="bc-lap-error" style="display:none;"></div>
    </div>
  `;
}

function bcLapTabBarHtml() {
  return BC_LAP_REPORTS.map(r => `<button type="button" class="bc-tab-btn ${BC_LAP_STATE.activeReport === r.key ? 'active' : ''}" onclick="bcLapSwitchReport('${r.key}')">${escapeHtml(r.label)}</button>`).join('');
}

function bcLapSwitchReport(key) {
  BC_LAP_STATE.activeReport = key;
  const barEl = document.getElementById('bcLapTabBar');
  if (barEl) barEl.innerHTML = bcLapTabBarHtml();
  if (BC_LAP_STATE.from && BC_LAP_STATE.to) bcLapFetchActive();
}

async function bcLapApply() {
  const from = document.getElementById('bcLapDateFrom').value;
  const to = document.getElementById('bcLapDateTo').value;
  const errEl = document.getElementById('bcLapFilterError');
  const error = !from || !to ? 'Tanggal Pelaksanaan Mulai dan Selesai wajib diisi.'
    : from > to ? 'Tanggal Mulai tidak boleh setelah Tanggal Selesai.' : '';
  if (error) {
    errEl.textContent = error;
    errEl.style.display = 'block';
    return;
  }
  errEl.style.display = 'none';
  BC_LAP_STATE.from = from;
  BC_LAP_STATE.to = to;
  await bcLapFetchActive();
}

async function bcLapFetchActive() {
  const def = BC_LAP_REPORTS.find(r => r.key === BC_LAP_STATE.activeReport);
  const bodyEl = document.getElementById('bcLapBody');
  bodyEl.innerHTML = `<div class="placeholder-box">Memuat…</div>`;
  try {
    const res = await apiFetch(`${BC_LAP_API}/${def.endpoint}?from=${encodeURIComponent(BC_LAP_STATE.from)}&to=${encodeURIComponent(BC_LAP_STATE.to)}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    BC_LAP_STATE.rows = await res.json();
    bodyEl.innerHTML = bcLapReportHtml(def, BC_LAP_STATE.rows);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    bodyEl.innerHTML = `<div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function bcLapReportHtml(def, rows) {
  return `
    <div class="bc-lap-actions">
      <button type="button" class="bor-btn bor-btn-outline" onclick="bcLapExportXlsx('${def.key}')">Export XLSX</button>
      <button type="button" class="bor-btn bor-btn-outline" onclick="bcLapExportPdf('${def.key}')">Export PDF</button>
    </div>
    <div class="bo-table-wrap doc-card">
      <table class="doc-table">
        <thead><tr>${def.columns.map(c => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.length ? rows.map((r, i) => `<tr>${def.columns.map(c => `<td>${bcLapCellHtml(c, r, i)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${def.columns.length}" class="bo-empty-cell">${def.emptyText}</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

function bcLapExportXlsx(key) {
  const def = BC_LAP_REPORTS.find(r => r.key === key);
  const rows = BC_LAP_STATE.rows || [];
  const aoa = [def.columns.map(c => c.label)];
  rows.forEach((r, i) => aoa.push(def.columns.map(c => c.get(r, i))));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, def.label.slice(0, 31));
  XLSX.writeFile(wb, `${def.filenameBase}.xlsx`);
}

let bcLapLogoDataUrl = null;

async function bcLapLoadLogo() {
  if (bcLapLogoDataUrl) return bcLapLogoDataUrl;
  try {
    const blob = await (await fetch('img/pdp-logo.png')).blob();
    bcLapLogoDataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  } catch (e) {
    bcLapLogoDataUrl = null;
  }
  return bcLapLogoDataUrl;
}

function bcLapFmtPeriod(iso) {
  const [y, m, d] = String(iso).split('-');
  return `${d}/${m}/${y}`;
}

async function bcLapExportPdf(key) {
  const def = BC_LAP_REPORTS.find(r => r.key === key);
  const rows = BC_LAP_STATE.rows || [];
  const logo = await bcLapLoadLogo();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 12;
  const NAVY = [43, 47, 107];
  const RED = [200, 48, 47];
  const GREY = [110, 110, 120];
  const printed = new Date().toLocaleString('id-ID', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const nb = v => String(v).replace(/ \*$/, '\u00A0*');

  const drawHeader = () => {
    // logo aspect 1486:492
    if (logo) doc.addImage(logo, 'PNG', M, 8, 42, 42 * 492 / 1486);
    doc.setTextColor(...NAVY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(`Laporan ${def.label}`, pageW - M, 14, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...GREY);
    doc.text('Pengawasan Pabean — Master PDP', pageW - M, 19.5, { align: 'right' });
    if (BC_LAP_STATE.from && BC_LAP_STATE.to) {
      doc.text(`Periode: ${bcLapFmtPeriod(BC_LAP_STATE.from)} s/d ${bcLapFmtPeriod(BC_LAP_STATE.to)}`, pageW - M, 24, { align: 'right' });
    }
    doc.text(`Dicetak: ${printed}`, pageW - M, 28.5, { align: 'right' });
    // accent rule: navy with red lead
    doc.setFillColor(...NAVY);
    doc.rect(M, 33, pageW - 2 * M, 0.8, 'F');
    doc.setFillColor(...RED);
    doc.rect(M, 33, 30, 0.8, 'F');
  };

  const drawFooter = (pageNo) => {
    doc.setDrawColor(210, 210, 215);
    doc.setLineWidth(0.2);
    doc.line(M, pageH - 14, pageW - M, pageH - 14);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(...GREY);
    doc.setFont('helvetica', 'normal');
    doc.text(`Halaman ${pageNo}`, pageW - M, pageH - 10, { align: 'right' });
  };

  doc.autoTable({
    startY: 38,
    margin: { top: 38, left: M, right: M, bottom: 18 },
    head: [def.columns.map(c => c.label)],
    body: rows.map((r, i) => def.columns.map(c => nb(c.get(r, i)))),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 1.8, textColor: [40, 40, 50], lineColor: [222, 222, 228], lineWidth: 0.15, valign: 'middle' },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold', halign: 'left', lineColor: NAVY },
    alternateRowStyles: { fillColor: [246, 247, 251] },
    didDrawPage: (data) => {
      drawHeader();
      drawFooter(data.pageNumber);
    },
  });

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...GREY);
    doc.setFillColor(255, 255, 255);
    doc.rect(pageW - M - 40, pageH - 13, 40, 5, 'F');
    doc.text(`Halaman ${p} dari ${total}`, pageW - M, pageH - 10, { align: 'right' });
  }
  doc.save(`${def.filenameBase}.pdf`);
}

function renderBeaCukaiLaporan(container) {
  masterSetActiveNav('bea-cukai-laporan');
  BC_LAP_STATE.rows = [];
  // Default window: 1 Jan of this year through today, loaded straight away so the
  // page never opens on an empty table.
  if (!BC_LAP_STATE.from || !BC_LAP_STATE.to) {
    const today = bcLapTodayIso();
    BC_LAP_STATE.from = `${today.slice(0, 4)}-01-01`;
    BC_LAP_STATE.to = today;
  }
  container.innerHTML = `
    <div class="page-head">
      <h1>Laporan</h1>
      <div class="breadcrumb">Master <span class="current">/ Pengawasan Pabean / Laporan</span></div>
    </div>
    ${bcLapFilterBarHtml()}
    <div class="bc-tabbar" id="bcLapTabBar">${bcLapTabBarHtml()}</div>
    <div id="bcLapBody"><div class="placeholder-box">Memuat…</div></div>
  `;
  bcLapFetchActive();
}

// =====================================================================================
// Ringkasan Umum — scoped-down anchorage dashboard (docs/bea-cukai-implementation-
// plan.md §3). A period selector drives every figure on the page via one API call
// (GET /ringkasan). Deliberately built only from data PDP owns: vessel count and
// tonnage (booking_orders.masuk_kp_at/selesai_muat_at + barges, all real), Geared/
// Gearless split (booking_orders.vessel_type, real) and destination-country mix
// (Booking Order's own destinationNation, real). Top Eksportir groups by the
// Shipper's company name (Shipper = Eksportir, CONTEXT.md). Jumlah PEB, Bea
// Keluar, Kode HS, Nama PPJK and Top Penerima are CEISA declaration data with no
// PDP source at all — rendered as a static "Memerlukan Integrasi CEISA" panel
// instead of faked numbers, per the scoping decision in the implementation plan.
// =====================================================================================

const BC_RK_API = BC_API + '/ringkasan';

const BC_RK_PRESETS = [
  { key: 'bulan-ini', label: 'Bulan Ini' },
  { key: 'bulan-lalu', label: 'Bulan Lalu' },
  { key: 'kuartal-ini', label: 'Kuartal Ini' },
  { key: 'tahun-ini', label: 'Tahun Ini' },
  { key: 'custom', label: 'Kustom' },
];

const BC_RK_STATE = { preset: 'bulan-ini', from: null, to: null, data: null };

function bcRkPad2(n) { return String(n).padStart(2, '0'); }
function bcRkDateInputValue(d) { return `${d.getFullYear()}-${bcRkPad2(d.getMonth() + 1)}-${bcRkPad2(d.getDate())}`; }
function bcRkStartOfDayIso(d) { return `${bcRkDateInputValue(d)}T00:00:00`; }
function bcRkEndOfDayIso(d) { return `${bcRkDateInputValue(d)}T23:59:59`; }

// Preset -> {from, to} as calendar dates (inclusive); 'custom' is resolved from
// the date inputs instead, see bcRkApplyCustom.
function bcRkPresetRange(preset) {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  if (preset === 'bulan-ini') return { from: new Date(y, m, 1), to: now };
  if (preset === 'bulan-lalu') return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0) };
  if (preset === 'kuartal-ini') { const qStartMonth = Math.floor(m / 3) * 3; return { from: new Date(y, qStartMonth, 1), to: now }; }
  if (preset === 'tahun-ini') return { from: new Date(y, 0, 1), to: now };
  return { from: new Date(y, m, 1), to: now };
}

function bcRkSelectPreset(preset) {
  BC_RK_STATE.preset = preset;
  if (preset !== 'custom') {
    const r = bcRkPresetRange(preset);
    BC_RK_STATE.from = r.from;
    BC_RK_STATE.to = r.to;
    bcRkFetchAndRender();
  } else {
    bcRkRenderShell();
  }
}

function bcRkApplyCustom() {
  const fromEl = document.getElementById('bcRkCustomFrom');
  const toEl = document.getElementById('bcRkCustomTo');
  const from = fromEl && fromEl.value ? new Date(fromEl.value + 'T00:00:00') : null;
  const to = toEl && toEl.value ? new Date(toEl.value + 'T00:00:00') : null;
  if (!from || !to || isNaN(from.getTime()) || isNaN(to.getTime()) || from > to) {
    alert('Pilih rentang tanggal yang valid (Dari harus sebelum atau sama dengan Sampai).');
    return;
  }
  BC_RK_STATE.from = from;
  BC_RK_STATE.to = to;
  bcRkFetchAndRender();
}

function bcRkPeriodBarHtml() {
  return `
    <div class="bc-rk-period-bar">
      <div class="bc-rk-preset-group">
        ${BC_RK_PRESETS.map(p => `<button type="button" class="bc-rk-preset-btn ${BC_RK_STATE.preset === p.key ? 'active' : ''}" onclick="bcRkSelectPreset('${p.key}')">${p.label}</button>`).join('')}
      </div>
      ${BC_RK_STATE.preset === 'custom' ? `
        <div class="bc-rk-custom-range">
          <div class="bc-filter-field">
            <label>Dari</label>
            <input type="date" id="bcRkCustomFrom" value="${BC_RK_STATE.from ? bcRkDateInputValue(BC_RK_STATE.from) : ''}">
          </div>
          <div class="bc-filter-field">
            <label>Sampai</label>
            <input type="date" id="bcRkCustomTo" value="${BC_RK_STATE.to ? bcRkDateInputValue(BC_RK_STATE.to) : ''}">
          </div>
          <button type="button" class="bor-btn bor-btn-solid" onclick="bcRkApplyCustom()">Terapkan</button>
        </div>
      ` : ''}
      ${BC_RK_STATE.from && BC_RK_STATE.to ? `<div class="bc-rk-period-label">${bcFormatDate(BC_RK_STATE.from)} &ndash; ${bcFormatDate(BC_RK_STATE.to)}</div>` : ''}
    </div>
  `;
}

// --- KPI row -------------------------------------------------------------------

// Lower-is-better metrics (cycle time) invert which delta direction reads as good.
function bcRkDeltaHtml(deltaPct, invertGood) {
  if (deltaPct == null) return `<span class="bc-rk-delta bc-rk-delta-flat">Baru</span>`;
  const rounded = Math.round(deltaPct * 10) / 10;
  if (Math.abs(rounded) < 0.05) return `<span class="bc-rk-delta bc-rk-delta-flat">0%</span>`;
  const isUp = rounded > 0;
  const isGood = invertGood ? !isUp : isUp;
  const arrow = isUp ? '&#9650;' : '&#9660;';
  return `<span class="bc-rk-delta ${isGood ? 'bc-rk-delta-up' : 'bc-rk-delta-down'}">${arrow} ${Math.abs(rounded)}%</span>`;
}

function bcRkHoursToDuration(hours) {
  if (hours == null) return null;
  const total = Math.round(hours);
  return { days: Math.floor(total / 24), hours: total % 24 };
}

function bcRkKpiCardHtml(opts) {
  return `
    <div class="bc-rk-kpi-card">
      <div class="bc-rk-kpi-label">${opts.label}</div>
      <div class="bc-rk-kpi-value-row">
        <span class="bc-rk-kpi-value">${opts.value}</span>
        ${opts.unit ? `<span class="bc-rk-kpi-unit">${opts.unit}</span>` : ''}
        ${bcRkDeltaHtml(opts.deltaPct, opts.invertGood)}
      </div>
      <div class="bc-rk-kpi-compare">vs periode sebelumnya: ${opts.previousLabel}</div>
    </div>
  `;
}

function bcRkKpiRowHtml(summary) {
  const cycleCur = bcRkHoursToDuration(summary.avgCycleHours.current);
  const cyclePrev = bcRkHoursToDuration(summary.avgCycleHours.previous);
  return `
    <div class="bc-rk-kpi-row">
      ${bcRkKpiCardHtml({
        label: 'Jumlah Vessel Masuk KP', value: bcThousands(summary.vesselCount.current), unit: 'vessel',
        deltaPct: summary.vesselCount.deltaPct, previousLabel: `${bcThousands(summary.vesselCount.previous)} vessel`,
      })}
      ${bcRkKpiCardHtml({
        label: 'Tonase Selesai Dimuat', value: bcThousands(Math.round(summary.tonnage.current)), unit: 'MT',
        deltaPct: summary.tonnage.deltaPct, previousLabel: `${bcThousands(Math.round(summary.tonnage.previous))} MT`,
      })}
      ${bcRkKpiCardHtml({
        label: 'Rata-rata Cycle Time', value: cycleCur ? formatDurationIDClient(cycleCur) : '-', unit: '',
        deltaPct: summary.avgCycleHours.deltaPct, invertGood: true,
        previousLabel: cyclePrev ? formatDurationIDClient(cyclePrev) : '-',
      })}
    </div>
  `;
}

// --- Line chart engine (shared by the two YoY trend charts + the cycle-time
// trend). Emphasis form per the dataviz skill: current period is the point (solid
// blue), previous year is context (muted gray, dashed) — not a second categorical
// series, since the reader's job is "how does now compare to a year ago", not
// "tell these two series apart" as peers. ----------------------------------------

const BC_RK_CHART_H = 200, BC_RK_CHART_PAD_L = 46, BC_RK_CHART_PAD_R = 10, BC_RK_CHART_PAD_T = 14, BC_RK_CHART_PAD_B = 26;
const BC_RK_CHARTS = {};

function bcRkChartX(i, n, w) {
  const usable = w - BC_RK_CHART_PAD_L - BC_RK_CHART_PAD_R;
  return n <= 1 ? BC_RK_CHART_PAD_L + usable / 2 : BC_RK_CHART_PAD_L + (i / (n - 1)) * usable;
}
function bcRkChartY(v, scale) {
  const usable = BC_RK_CHART_H - BC_RK_CHART_PAD_T - BC_RK_CHART_PAD_B;
  const t = (v - scale.min) / (scale.max - scale.min || 1);
  return BC_RK_CHART_PAD_T + (1 - t) * usable;
}
function bcRkChartScale(rows, keys) {
  let max = 0;
  rows.forEach(r => keys.forEach(k => { const v = r[k]; if (v != null && v > max) max = v; }));
  if (max <= 0) return { min: 0, max: 1 };
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const step = pow / 2 || 1;
  return { min: 0, max: Math.ceil(max / step) * step };
}
function bcRkLinePath(rows, key, scale, w) {
  let d = '', started = false;
  rows.forEach((r, i) => {
    const v = r[key];
    if (v == null) { started = false; return; }
    const x = bcRkChartX(i, rows.length, w).toFixed(1);
    const y = bcRkChartY(v, scale).toFixed(1);
    d += `${started ? 'L' : 'M'}${x} ${y} `;
    started = true;
  });
  return d.trim();
}

function bcRkLineChartSvg(idPrefix, rows, opts, w) {
  const keys = opts.prevKey ? [opts.currentKey, opts.prevKey] : [opts.currentKey];
  const scale = bcRkChartScale(rows, keys);
  const n = rows.length;
  const usableH = BC_RK_CHART_H - BC_RK_CHART_PAD_T - BC_RK_CHART_PAD_B;
  const gridLines = [0, 1 / 3, 2 / 3, 1].map(t => {
    const value = scale.max - t * (scale.max - scale.min);
    const y = (BC_RK_CHART_PAD_T + t * usableH).toFixed(1);
    return `<line x1="${BC_RK_CHART_PAD_L}" y1="${y}" x2="${w - BC_RK_CHART_PAD_R}" y2="${y}" class="bc-rk-chart-grid"/>` +
      `<text x="${BC_RK_CHART_PAD_L - 8}" y="${(Number(y) + 4).toFixed(1)}" class="bc-rk-chart-axis-label" text-anchor="end">${opts.axisFmt ? opts.axisFmt(value) : Math.round(value)}</text>`;
  }).join('');
  const xTickCount = Math.min(6, n);
  const xIdx = new Set();
  for (let k = 0; k < xTickCount; k++) xIdx.add(n <= 1 ? 0 : Math.round((k * (n - 1)) / (xTickCount - 1)));
  const xLabels = [...xIdx].map(i => `<text x="${bcRkChartX(i, n, w).toFixed(1)}" y="${BC_RK_CHART_H - 8}" class="bc-rk-chart-axis-label" text-anchor="middle">${escapeHtml(rows[i].shortLabel)}</text>`).join('');
  const prevPath = opts.prevKey ? bcRkLinePath(rows, opts.prevKey, scale, w) : '';
  const curPath = bcRkLinePath(rows, opts.currentKey, scale, w);
  const lastIdx = [...rows].map((r, i) => i).reverse().find(i => rows[i][opts.currentKey] != null);
  // Optional dashed "Rata-rata" reference line (Dashboard Ekspor).
  let avgLine = '';
  if (opts.avgValue != null) {
    const ay = bcRkChartY(opts.avgValue, scale).toFixed(1);
    const txt = `Rata-rata (${opts.avgFmt ? opts.avgFmt(opts.avgValue) : Math.round(opts.avgValue)})`;
    avgLine = `<line x1="${BC_RK_CHART_PAD_L}" y1="${ay}" x2="${w - BC_RK_CHART_PAD_R}" y2="${ay}" stroke="#1baf7a" stroke-width="1.5" stroke-dasharray="5 4"/>` +
      `<text x="${BC_RK_CHART_PAD_L + 6}" y="${(Number(ay) - 5).toFixed(1)}" font-size="10.5" font-weight="700" fill="#0f7a54">${txt}</text>`;
  }
  const dot = lastIdx != null ? `<circle cx="${bcRkChartX(lastIdx, n, w).toFixed(1)}" cy="${bcRkChartY(rows[lastIdx][opts.currentKey], scale).toFixed(1)}" r="4" fill="#2a78d6" stroke="#fff" stroke-width="2"/>` : '';
  return `
    <svg class="bc-rk-chart-svg" id="${idPrefix}Svg" width="${w}" height="${BC_RK_CHART_H}" viewBox="0 0 ${w} ${BC_RK_CHART_H}">
      ${gridLines}
      <line x1="${BC_RK_CHART_PAD_L}" y1="${BC_RK_CHART_H - BC_RK_CHART_PAD_B}" x2="${w - BC_RK_CHART_PAD_R}" y2="${BC_RK_CHART_H - BC_RK_CHART_PAD_B}" class="bc-rk-chart-axis"/>
      ${avgLine}
      ${prevPath ? `<path d="${prevPath}" fill="none" stroke="#898781" stroke-width="2" stroke-dasharray="4 3" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      ${curPath ? `<path d="${curPath}" fill="none" stroke="#2a78d6" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      ${dot}
      ${xLabels}
      <line id="${idPrefix}Crosshair" x1="0" y1="${BC_RK_CHART_PAD_T}" x2="0" y2="${BC_RK_CHART_H - BC_RK_CHART_PAD_B}" class="bc-rk-chart-crosshair" style="opacity:0" pointer-events="none"/>
      <rect id="${idPrefix}Hit" x="${BC_RK_CHART_PAD_L}" y="${BC_RK_CHART_PAD_T}" width="${w - BC_RK_CHART_PAD_L - BC_RK_CHART_PAD_R}" height="${usableH}" fill="#000" fill-opacity="0" style="pointer-events:all;cursor:crosshair;"/>
    </svg>
    <div class="bc-rk-chart-tooltip" id="${idPrefix}Tooltip" style="display:none;"></div>
  `;
}

function bcRkAttachChartHover(idPrefix, rows, opts, w) {
  const svg = document.getElementById(idPrefix + 'Svg');
  const hit = document.getElementById(idPrefix + 'Hit');
  const crosshair = document.getElementById(idPrefix + 'Crosshair');
  const tooltip = document.getElementById(idPrefix + 'Tooltip');
  const wrap = svg ? svg.closest('.bc-rk-chart-wrap') : null;
  if (!svg || !hit || !crosshair || !tooltip || !wrap || !rows.length) return;
  const n = rows.length;

  function idxFromX(clientX) {
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * w;
    const usable = w - BC_RK_CHART_PAD_L - BC_RK_CHART_PAD_R;
    if (n <= 1) return 0;
    const frac = (svgX - BC_RK_CHART_PAD_L) / usable;
    return Math.min(n - 1, Math.max(0, Math.round(frac * (n - 1))));
  }

  function addRow(color, label, val, dashed) {
    const line = document.createElement('div');
    line.className = 'bc-rk-chart-tooltip-row';
    const key = document.createElement('span');
    key.className = 'bc-rk-chart-tooltip-key';
    key.style.background = dashed ? 'repeating-linear-gradient(90deg, ' + color + ' 0 4px, transparent 4px 6px)' : color;
    const lab = document.createElement('span');
    lab.className = 'bc-rk-chart-tooltip-label';
    lab.textContent = label;
    const v = document.createElement('span');
    v.className = 'bc-rk-chart-tooltip-value';
    v.textContent = val;
    line.append(key, lab, v);
    return line;
  }

  function showAt(idx, clientX, clientY) {
    const row = rows[idx];
    const x = bcRkChartX(idx, n, w).toFixed(1);
    crosshair.setAttribute('x1', x);
    crosshair.setAttribute('x2', x);
    crosshair.style.opacity = '1';
    tooltip.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'bc-rk-chart-tooltip-date';
    head.textContent = row.label;
    tooltip.appendChild(head);
    const fmt = v => (v == null ? '-' : (opts.tooltipFmt ? opts.tooltipFmt(v) : v));
    tooltip.appendChild(addRow('#2a78d6', opts.currentLabel, fmt(row[opts.currentKey]), false));
    if (opts.prevKey) tooltip.appendChild(addRow('#898781', opts.prevLabel, fmt(row[opts.prevKey]), true));
    tooltip.style.display = 'block';
    const wrapRect = wrap.getBoundingClientRect();
    const tw = tooltip.offsetWidth || 150;
    let left = clientX - wrapRect.left + 14;
    if (left + tw > wrapRect.width - 8) left = clientX - wrapRect.left - tw - 14;
    let top = clientY - wrapRect.top - 10;
    if (top < 0) top = 8;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }
  function hide() { crosshair.style.opacity = '0'; tooltip.style.display = 'none'; }

  hit.addEventListener('pointermove', e => showAt(idxFromX(e.clientX), e.clientX, e.clientY));
  hit.addEventListener('pointerleave', hide);
}

// idPrefix is also the mount element's id. Registers into BC_RK_CHARTS so the
// resize handler below can redraw it at the new measured width.
function bcRkRenderChart(idPrefix, rows, opts) {
  const mount = document.getElementById(idPrefix);
  if (!mount) return;
  const w = mount.clientWidth || 480;
  mount.innerHTML = bcRkLineChartSvg(idPrefix, rows, opts, w);
  bcRkAttachChartHover(idPrefix, rows, opts, w);
  BC_RK_CHARTS[idPrefix] = { rows, opts };
}

let bcRkResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(bcRkResizeTimer);
  bcRkResizeTimer = setTimeout(() => {
    Object.keys(BC_RK_CHARTS).forEach(idPrefix => {
      const entry = BC_RK_CHARTS[idPrefix];
      if (document.getElementById(idPrefix)) bcRkRenderChart(idPrefix, entry.rows, entry.opts);
      else delete BC_RK_CHARTS[idPrefix];
    });
  }, 150);
});

// --- Top Eksportir — single-hue ranked bar (magnitude, not identity: see the
// dataviz skill's "compare magnitude low->high" row). Grouping by the Shipper's
// eksportir name happens here, client-side, per the module header comment. -----

function bcRkTopEksportirHtml(eksportirSource) {
  const totals = new Map();
  eksportirSource.forEach(r => {
    const name = r.eksportir || '-';
    totals.set(name, (totals.get(name) || 0) + r.tonnage);
  });
  const ranked = [...totals.entries()].map(([name, tonnage]) => ({ name, tonnage })).sort((a, b) => b.tonnage - a.tonnage).slice(0, 6);
  if (!ranked.length) return `<div class="placeholder-box">Tidak ada tonase selesai dimuat pada periode ini.</div>`;
  const max = ranked[0].tonnage || 1;
  return `
    <div class="bc-rk-bars">
      ${ranked.map(r => `
        <div class="bc-rk-bar-row">
          <div class="bc-rk-bar-name" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</div>
          <div class="bc-rk-bar-track"><div class="bc-rk-bar-fill" style="width:${Math.max(2, (r.tonnage / max) * 100)}%"></div></div>
          <div class="bc-rk-bar-value">${bcThousands(Math.round(r.tonnage))} MT</div>
        </div>
      `).join('')}
    </div>
  `;
}

// --- Stacked-bar mix helper — part-to-whole, per the dataviz skill's "part-to-whole ->
// stacked bar" row, categorical hues assigned in the validated fixed order (blue,
// orange, aqua, yellow, magenta), folding anything past the 5th into a neutral
// "Lainnya" segment. Used for the Geared/Gearless split below; the matching
// destination-country mix was removed per the customer's field changes — Negara
// Tujuan is commercial detail a regulator has no need for on this dashboard. -------

const BC_RK_CATEGORICAL = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4'];
const BC_RK_OTHER_COLOR = '#c3c2b7';

function bcRkStackedMixHtml(items, opts) {
  const total = items.reduce((s, r) => s + r.count, 0);
  if (!total) return `<div class="placeholder-box">${opts.emptyText}</div>`;
  const top = items.slice(0, 5);
  const rest = items.slice(5);
  const restTotal = rest.reduce((s, r) => s + r.count, 0);
  const segments = top.map((r, i) => ({ label: r[opts.labelKey], count: r.count, color: BC_RK_CATEGORICAL[i] }));
  if (restTotal > 0) segments.push({ label: 'Lainnya', count: restTotal, color: BC_RK_OTHER_COLOR });
  return `
    <div class="bc-rk-stack">
      ${segments.map(s => `<div class="bc-rk-stack-seg" style="width:${(s.count / total * 100).toFixed(2)}%;background:${s.color}" title="${escapeHtml(s.label)}: ${s.count} (${(s.count / total * 100).toFixed(1)}%)"></div>`).join('')}
    </div>
    <div class="bc-rk-stack-legend">
      ${segments.map(s => `
        <div class="bc-rk-stack-legend-item">
          <span class="bc-rk-stack-legend-swatch" style="background:${s.color}"></span>
          ${escapeHtml(s.label)} &mdash; ${s.count} (${(s.count / total * 100).toFixed(1)}%)
        </div>
      `).join('')}
    </div>
  `;
}

function bcRkVesselTypeSplitHtml(vesselTypeSplit) {
  const norm = vesselTypeSplit.map(r => ({ label: r.type === 'Gear' ? 'Geared' : r.type === 'Gearless' ? 'Gearless' : (r.type || 'Tidak diketahui'), count: r.count }))
    .sort((a, b) => b.count - a.count);
  return bcRkStackedMixHtml(norm, { labelKey: 'label', emptyText: 'Tidak ada vessel masuk KP pada periode ini.' });
}

// --- CEISA scope panel — static, no data fetch. Exists so the customer sees the
// request was understood, not silently dropped (docs/bea-cukai-implementation-
// plan.md §3: "does the general dashboard come from CEISA, or do you want PDP's
// anchorage-scoped equivalent?"). ------------------------------------------------

const BC_RK_CEISA_ITEMS = ['Jumlah PEB', 'Bea Keluar', 'Kode HS', 'Nama PPJK', 'Top Penerima'];

function bcRkCeisaPanelHtml() {
  return `
    <div class="bo-card bc-rk-ceisa-card">
      <div class="bc-rk-ceisa-head">
        <h3>Cakupan Data CEISA</h3>
        <span class="bc-rk-ceisa-badge">Memerlukan Integrasi CEISA</span>
      </div>
      <div class="bc-rk-ceisa-note">
        Lima metrik berikut adalah data deklarasi kepabeanan (CEISA/PEB) yang bersumber dari sistem DJBC, bukan dari PDP.
        PDP adalah platform operator labuh jangkar (anchorage) dan tidak menjadi system of record untuk nomor PEB atau nilai bea keluar —
        metrik ini akan tersedia setelah integrasi data CEISA disepakati dan dibangun.
      </div>
      <div class="bc-rk-ceisa-list">
        ${BC_RK_CEISA_ITEMS.map(label => `<span class="bc-rk-ceisa-item">${escapeHtml(label)}</span>`).join('')}
      </div>
    </div>
  `;
}

// --- Page assembly ---------------------------------------------------------------

function bcRkShortLabel(monthLabel) { return monthLabel.split(' ')[0]; }

function bcRkBody(data) {
  return `
    ${bcRkKpiRowHtml(data.summary)}

    <div class="bc-rk-charts-grid">
      <div class="bo-card bc-rk-chart-card">
        <div class="bc-rk-chart-head"><h3>Tren Bulanan &mdash; Jumlah Vessel</h3></div>
        <div class="bc-rk-chart-legend">
          <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch" style="background:#2a78d6"></span>Periode berjalan</span>
          <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch dashed"></span>Tahun lalu</span>
        </div>
        <div class="bc-rk-chart-wrap" id="bcRkChartVessel"></div>
      </div>
      <div class="bo-card bc-rk-chart-card">
        <div class="bc-rk-chart-head"><h3>Tren Bulanan &mdash; Tonase (MT)</h3></div>
        <div class="bc-rk-chart-legend">
          <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch" style="background:#2a78d6"></span>Periode berjalan</span>
          <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch dashed"></span>Tahun lalu</span>
        </div>
        <div class="bc-rk-chart-wrap" id="bcRkChartTonnage"></div>
      </div>
    </div>

    <div class="bc-rk-charts-grid">
      <div class="bo-card bc-rk-chart-card">
        <div class="bc-rk-chart-head"><h3>Top Eksportir berdasarkan Tonase</h3></div>
        ${bcRkTopEksportirHtml(data.eksportirSource)}
      </div>
      <div class="bo-card bc-rk-chart-card">
        <div class="bc-rk-chart-head"><h3>Rata-rata Cycle Time &mdash; Tren Bulanan</h3></div>
        <div class="bc-rk-chart-legend">
          <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch" style="background:#2a78d6"></span>Rata-rata per bulan</span>
        </div>
        <div class="bc-rk-chart-wrap" id="bcRkChartCycle"></div>
      </div>
    </div>

    <div class="bo-card bc-rk-chart-card" style="margin-bottom:20px;">
      <div class="bc-rk-chart-head"><h3>Jenis Vessel &mdash; Geared / Gearless</h3></div>
      ${bcRkVesselTypeSplitHtml(data.vesselTypeSplit)}
    </div>

    ${bcRkCeisaPanelHtml()}
  `;
}

function bcRkRenderCharts(data) {
  const trend = data.monthlyTrend.map(m => ({ ...m, shortLabel: bcRkShortLabel(m.label) }));
  bcRkRenderChart('bcRkChartVessel', trend, {
    currentKey: 'vesselCount', prevKey: 'vesselCountPrevYear',
    currentLabel: 'Periode berjalan', prevLabel: 'Tahun lalu',
    tooltipFmt: v => `${bcThousands(v)} vessel`,
  });
  bcRkRenderChart('bcRkChartTonnage', trend, {
    currentKey: 'tonnage', prevKey: 'tonnagePrevYear',
    currentLabel: 'Periode berjalan', prevLabel: 'Tahun lalu',
    tooltipFmt: v => `${bcThousands(Math.round(v))} MT`,
    axisFmt: v => v >= 1000 ? `${Math.round(v / 1000)}k` : Math.round(v),
  });
  bcRkRenderChart('bcRkChartCycle', trend, {
    currentKey: 'avgCycleHours', currentLabel: 'Rata-rata per bulan',
    tooltipFmt: v => { const dur = bcRkHoursToDuration(v); return dur ? formatDurationIDClient(dur) : '-'; },
    axisFmt: v => `${Math.round(v)}j`,
  });
}

async function bcRkFetchAndRender() {
  const mount = document.getElementById('bcRkBody');
  if (!mount) return;
  mount.innerHTML = `<div class="placeholder-box">Memuat…</div>`;
  const barEl = document.getElementById('bcRkPeriodBar');
  if (barEl) barEl.innerHTML = bcRkPeriodBarHtml();
  try {
    const from = bcRkStartOfDayIso(BC_RK_STATE.from);
    const to = bcRkEndOfDayIso(BC_RK_STATE.to);
    const res = await apiFetch(`${BC_RK_API}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const data = await res.json();
    BC_RK_STATE.data = data;
    mount.innerHTML = bcRkBody(data);
    bcRkRenderCharts(data);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    mount.innerHTML = `<div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function bcRkRenderShell() {
  const barEl = document.getElementById('bcRkPeriodBar');
  if (barEl) barEl.innerHTML = bcRkPeriodBarHtml();
}

function renderBeaCukaiRingkasan(container) {
  masterSetActiveNav('bea-cukai-ringkasan');
  if (!BC_RK_STATE.from || !BC_RK_STATE.to) {
    const r = bcRkPresetRange(BC_RK_STATE.preset);
    BC_RK_STATE.from = r.from;
    BC_RK_STATE.to = r.to;
  }
  container.innerHTML = `
    <div class="page-head">
      <h1>Ringkasan Umum</h1>
      <div class="breadcrumb">Master <span class="current">/ Pengawasan Pabean / Ringkasan Umum</span></div>
    </div>
    <div id="bcRkPeriodBar">${bcRkPeriodBarHtml()}</div>
    <div id="bcRkBody"><div class="placeholder-box">Memuat…</div></div>
  `;
  bcRkFetchAndRender();
}
