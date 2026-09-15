const DOC_API_BASE = '/api/documents';

function docRowHtml(doc) {
  const preview = doc.original_filename
    ? `<a class="doc-preview-link" href="${withToken(DOC_API_BASE + '/' + doc.key + '/file')}" target="_blank" rel="noopener">${doc.original_filename}</a>`
    : `<span class="doc-empty">Tidak ada dokumen</span>`;

  const downloadBtn = doc.original_filename
    ? `<button class="doc-btn doc-btn-download" onclick="docDownload('${doc.key}')" title="Unduh">⬇</button>` : '';
  const deleteBtn = doc.original_filename
    ? `<button class="doc-btn doc-btn-delete" onclick="docDelete('${doc.key}')" title="Hapus">🗑</button>` : '';

  return `
    <tr data-doc-row="${doc.key}">
      <td>${doc.label}</td>
      <td>${preview}</td>
      <td class="doc-actions">
        <button class="doc-btn doc-btn-upload" onclick="docTriggerUpload('${doc.key}')" title="Upload">⬆</button>${downloadBtn}${deleteBtn}
        <input type="file" id="doc-file-${doc.key}" style="display:none" onchange="docUpload('${doc.key}', this)">
      </td>
    </tr>
  `;
}

function docTableHtml(docs) {
  return `
    <div class="page-head">
      <h1>Dokumen</h1>
      <div class="breadcrumb">Company <span class="current">/ Dokumen</span></div>
    </div>
    <div class="doc-card">
      <table class="doc-table">
        <thead><tr><th>Nama Document</th><th>Preview</th><th>Aksi</th></tr></thead>
        <tbody>${docs.map(docRowHtml).join('')}</tbody>
      </table>
    </div>
  `;
}

async function renderDocuments(contentEl) {
  contentEl.innerHTML = `<h1>Dokumen</h1><div class="placeholder-box">Loading…</div>`;
  try {
    const res = await apiFetch(DOC_API_BASE);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const docs = await res.json();
    contentEl.innerHTML = docTableHtml(docs);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Dokumen</h1><div class="placeholder-box">Failed to load: ${err.message}</div>`;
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
  window.open(withToken(`${DOC_API_BASE}/${key}/file`), '_blank');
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
