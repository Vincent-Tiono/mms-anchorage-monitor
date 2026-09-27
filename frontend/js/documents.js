const DOC_API_BASE = window.API_ORIGIN + '/api/documents';

function escapeJsStr(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function docRowHtml(doc) {
  const isMaster = currentUser?.role === 'master';
  const preview = doc.original_filename
    ? `<a class="doc-preview-link" href="#" onclick="docPreview('${doc.key}', '${escapeJsStr(doc.label)}'); return false;">${doc.original_filename}</a>`
    : `<span class="doc-empty">Tidak ada dokumen</span>`;

  const previewBtn = doc.original_filename
    ? `<button class="doc-btn doc-btn-preview" onclick="docPreview('${doc.key}', '${escapeJsStr(doc.label)}')" title="Pratinjau"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>` : '';
  const downloadBtn = doc.original_filename
    ? `<button class="doc-btn doc-btn-download" onclick="docDownload('${doc.key}')" title="Unduh">⬇</button>` : '';
  const deleteBtn = doc.original_filename && !isMaster
    ? `<button class="doc-btn doc-btn-delete" onclick="docDelete('${doc.key}')" title="Hapus"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>` : '';

  // Master is view/download only — no upload/delete, and no icons when no document exists.
  const uploadBtn = isMaster ? ''
    : `<button class="doc-btn doc-btn-upload" onclick="docTriggerUpload('${doc.key}')" title="Unggah">⬆</button>`;
  const uploadInput = isMaster ? ''
    : `<input type="file" id="doc-file-${doc.key}" style="display:none" onchange="docUpload('${doc.key}', this)">`;

  return `
    <tr data-doc-row="${doc.key}">
      <td>${doc.label}</td>
      <td>${preview}</td>
      <td class="doc-actions">
        ${uploadBtn}${previewBtn}${downloadBtn}${deleteBtn}
        ${uploadInput}
      </td>
    </tr>
  `;
}

function docTableHtml(docs) {
  return `
    <div class="page-head">
      <h1>Dokumen</h1>
      <div class="breadcrumb">Perusahaan <span class="current">/ Dokumen</span></div>
    </div>
    <div class="doc-card">
      <table class="doc-table doc-table-fixed">
        <thead><tr><th style="width:30%">Nama Dokumen</th><th>Pratinjau</th><th style="width:230px">Aksi</th></tr></thead>
        <tbody>${docs.map(docRowHtml).join('')}</tbody>
      </table>
    </div>
  `;
}

async function renderDocuments(contentEl) {
  contentEl.innerHTML = `<h1>Dokumen</h1><div class="placeholder-box">Memuat…</div>`;
  try {
    const res = await apiFetch(scopedUrl(DOC_API_BASE));
    if (!res.ok) throw new Error(`API ${res.status}`);
    const docs = await res.json();
    contentEl.innerHTML = docTableHtml(docs);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Dokumen</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function docTriggerUpload(key) {
  document.getElementById(`doc-file-${key}`).click();
}

async function docUpload(key, inputEl) {
  const file = inputEl.files[0];
  if (!file) return;
  const body = new FormData();
  body.append('file', file);
  try {
    const res = await apiFetch(`${DOC_API_BASE}/${key}`, { method: 'POST', body });
    if (!res.ok) throw new Error(`API ${res.status}`);
    await renderDocuments(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal upload: ' + err.message);
  } finally {
    inputEl.value = '';
  }
}

function docDownload(key) {
  window.open(withToken(scopedUrl(`${DOC_API_BASE}/${key}/file`)), '_blank');
}

function docPreview(key, label) {
  const displayName = label.toLowerCase() === 'npwp' ? label.toUpperCase() : label;
  const url = withToken(scopedUrl(`${DOC_API_BASE}/${key}/preview`)) + '#view=FitH';
  const overlay = document.createElement('div');
  overlay.className = 'doc-preview-overlay';
  overlay.id = 'doc-preview-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) docClosePreview(); };
  overlay.innerHTML = `
    <div class="doc-preview-card">
      <div class="doc-preview-head">
        <h2>Pratinjau Dokumen ${escapeHtml(displayName)}</h2>
        <button class="doc-preview-close" onclick="docClosePreview()" title="Tutup">&times;</button>
      </div>
      <div class="doc-preview-body">
        <iframe src="${url}"></iframe>
      </div>
      <div class="doc-preview-foot">
        <button class="doc-btn doc-btn-outline" onclick="docClosePreview()">Tutup</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.addEventListener('keydown', docPreviewEscHandler);
}

function docPreviewEscHandler(e) {
  if (e.key === 'Escape') docClosePreview();
}

function docClosePreview() {
  const overlay = document.getElementById('doc-preview-overlay');
  if (overlay) overlay.remove();
  document.removeEventListener('keydown', docPreviewEscHandler);
}

async function docDelete(key) {
  if (!(await confirm('Hapus dokumen ini?'))) return;
  try {
    const res = await apiFetch(`${DOC_API_BASE}/${key}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`API ${res.status}`);
    await renderDocuments(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal hapus: ' + err.message);
  }
}
