// Master Chat module — every Booking Order thread that has at least one chat
// message, across all customers, in one inbox instead of buried per-vessel.
// Reuses the Percakapan wire format and endpoints from bookingOrder.js
// (borChatMessagesHtml, POST /:bookNumber/chat, POST /:bookNumber/decision) —
// this module is a new surface onto the same data, not a new chat backend.

const MASTER_CHAT_API_BASE = window.API_ORIGIN + '/api/master/chats';
let MASTER_CHAT_THREADS = [];
const MASTER_CHAT_STATE = { bookNumber: null, customerId: null, row: null };

async function renderMasterChatList(contentEl) {
  MASTER_VIEW_CUSTOMER_ID = null;
  MASTER_CHAT_STATE.bookNumber = null;
  MASTER_CHAT_STATE.customerId = null;
  MASTER_CHAT_STATE.row = null;
  masterSetActiveNav('master-chat');
  contentEl.innerHTML = `
    <div class="master-chat-page">
      <div class="page-head">
        <h1>Chat</h1>
        <div class="breadcrumb">Master <span class="current">/ Chat</span></div>
      </div>
      <div class="placeholder-box">Memuat…</div>
    </div>
  `;
  try {
    await masterChatLoadThreads();
    contentEl.innerHTML = `
      <div class="master-chat-page">
        <div class="page-head">
          <h1>Chat</h1>
          <div class="breadcrumb">Master <span class="current">/ Chat</span></div>
        </div>
        <div class="master-chat-layout">
          <div class="master-chat-threads" id="masterChatThreadList">${masterChatThreadListHtml()}</div>
          <div class="master-chat-pane" id="masterChatPane">${masterChatEmptyPaneHtml()}</div>
        </div>
      </div>
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Chat</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

async function masterChatLoadThreads() {
  const res = await apiFetch(MASTER_CHAT_API_BASE);
  if (!res.ok) throw new Error(`API ${res.status}`);
  MASTER_CHAT_THREADS = await res.json();
}

function masterChatEmptyPaneHtml() {
  return `<div class="master-chat-empty-pane">Pilih percakapan di sebelah kiri.</div>`;
}

function masterChatSnippet(text) {
  text = text || '';
  return text.length > 60 ? text.slice(0, 59) + '…' : text;
}

function masterChatThreadListHtml() {
  if (!MASTER_CHAT_THREADS.length) return `<div class="notif-empty">Belum ada percakapan.</div>`;
  return MASTER_CHAT_THREADS.map(t => {
    const active = MASTER_CHAT_STATE.bookNumber === t.bookNumber && MASTER_CHAT_STATE.customerId === t.customerId;
    return `
    <div class="notif-item master-chat-thread-item ${t.unreadCount ? 'unread' : ''} ${active ? 'master-chat-thread-active' : ''}"
      onclick="masterChatOpenThread('${String(t.bookNumber).replace(/'/g, "\\'")}', ${t.customerId})">
      <div class="master-chat-thread-head">
        <span class="master-chat-thread-name">${pcEscapeHtml(t.customerName)}</span>
        ${t.unreadCount ? `<span class="master-chat-thread-badge">${t.unreadCount > 9 ? '9+' : t.unreadCount}</span>` : ''}
      </div>
      <div class="master-chat-thread-sub">${pcEscapeHtml(t.vessel || t.bookNumber)} &middot; ${pcEscapeHtml(t.bookNumber)}</div>
      <div class="notif-item-message">${pcEscapeHtml(masterChatSnippet(t.lastMessage))}</div>
      <div class="notif-item-time">${notifFmtTime(t.lastAt)}</div>
    </div>
  `;
  }).join('');
}

function masterChatRefreshThreadListDom() {
  const listEl = document.getElementById('masterChatThreadList');
  if (listEl) listEl.innerHTML = masterChatThreadListHtml();
}

const MASTER_CHAT_STATUS_PILL = {
  EDITING: 'status-onprogress', REQUESTED: 'status-submitted',
  APPROVED: 'status-done', PEB_SUBMITTED: 'status-submitted', CLEARED_OUTBOUND: 'status-done',
  REJECTED: 'status-cancel', CANCELED: 'status-canceled',
};

async function masterChatOpenThread(bookNumber, customerId) {
  MASTER_CHAT_STATE.bookNumber = bookNumber;
  MASTER_CHAT_STATE.customerId = customerId;
  MASTER_VIEW_CUSTOMER_ID = customerId;
  masterChatRefreshThreadListDom();

  const paneEl = document.getElementById('masterChatPane');
  if (paneEl) paneEl.innerHTML = `<div class="master-chat-empty-pane">Memuat…</div>`;
  try {
    const res = await apiFetch(scopedUrl(BO_API_BASE));
    if (!res.ok) throw new Error(`API ${res.status}`);
    const rows = await res.json();
    const row = rows.find(r => r.bookNumber === bookNumber);
    if (!row) throw new Error('Booking order tidak ditemukan.');
    // book_number is unique only per customer, not globally — isolate BO_DATA to this
    // one row so boRowReview()/boFindRow() (reused below) can't collide with another
    // customer's booking order that happens to share the same number.
    BO_DATA = [row];
    MASTER_CHAT_STATE.row = row;
    masterChatRenderPane();
    await masterChatMarkRead(bookNumber, customerId);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    if (paneEl) paneEl.innerHTML = `<div class="master-chat-empty-pane">Gagal memuat: ${err.message}</div>`;
  }
}

function masterChatRenderPane() {
  const row = MASTER_CHAT_STATE.row;
  const paneEl = document.getElementById('masterChatPane');
  if (!paneEl || !row) return;
  const review = boRowReview(row);
  const messages = review.chatMessages || [];
  const thread = MASTER_CHAT_THREADS.find(t => t.customerId === MASTER_CHAT_STATE.customerId && t.bookNumber === MASTER_CHAT_STATE.bookNumber);
  const customerName = thread ? thread.customerName : '';
  const pillClass = MASTER_CHAT_STATUS_PILL[row.status] || 'status-pending';
  const canceled = row.status === 'CANCELED';

  paneEl.innerHTML = `
    <div class="master-chat-pane-head">
      <div>
        <div class="master-chat-pane-title">${pcEscapeHtml(customerName)} &middot; ${pcEscapeHtml(row.vessel || '')}</div>
        <div class="master-chat-pane-sub">${pcEscapeHtml(row.bookNumber)} <span class="status-pill ${pillClass}">${pcEscapeHtml(row.status.replace('_', ' '))}</span></div>
      </div>
      <div class="master-chat-pane-actions">
        ${row.status === 'REQUESTED' ? `<button type="button" class="bor-btn bor-btn-solid" onclick="masterChatOpenDecisionModal()">Approve / Reject Form 3D</button>` : ''}
        <button type="button" class="bor-btn bor-btn-solid" onclick="masterOpenNotifBooking(${MASTER_CHAT_STATE.customerId}, '${String(row.bookNumber).replace(/'/g, "\\'")}')">Buka Booking Order</button>
      </div>
    </div>
    <div class="bor-chat-list" id="masterChatMessages">${borChatMessagesHtml(messages, row.chatRead)}</div>
    <div class="bor-chat-input-row">
      <input type="text" id="masterChatInput" ${canceled ? 'disabled placeholder="Booking order dibatalkan."' : 'placeholder="Tulis pesan..."'} onkeydown="if (event.key === 'Enter') masterChatSend()">
      <button type="button" class="bor-btn bor-btn-solid" onclick="masterChatSend()" ${canceled ? 'disabled' : ''}>Kirim</button>
    </div>
  `;
  const listEl = document.getElementById('masterChatMessages');
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
}

async function masterChatSend() {
  const input = document.getElementById('masterChatInput');
  const text = (input ? input.value : '').trim();
  if (!text || !MASTER_CHAT_STATE.bookNumber) return;
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(MASTER_CHAT_STATE.bookNumber)}/chat`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const { chatMessages } = await res.json();
    if (MASTER_CHAT_STATE.row) boRowReview(MASTER_CHAT_STATE.row).chatMessages = chatMessages;
    const listEl = document.getElementById('masterChatMessages');
    if (listEl) { listEl.innerHTML = borChatMessagesHtml(chatMessages, MASTER_CHAT_STATE.row?.chatRead); listEl.scrollTop = listEl.scrollHeight; }
    if (input) input.value = '';
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengirim pesan: ' + err.message);
  }
}

// Opening a thread auto-marks it read (standard chat behavior) — best-effort,
// a failure here shouldn't block viewing the conversation.
async function masterChatMarkRead(bookNumber, customerId) {
  try {
    await apiFetch(scopedUrl(`${MASTER_CHAT_API_BASE}/${encodeURIComponent(bookNumber)}/read`), { method: 'POST' });
    const t = MASTER_CHAT_THREADS.find(x => x.bookNumber === bookNumber && x.customerId === customerId);
    if (t) t.unreadCount = 0;
    masterChatRefreshThreadListDom();
    loadNotifications();
  } catch (err) { /* best-effort */ }
}

// --- Form 3D decision popup — reuses POST /:bookNumber/decision as-is (the one
// write exception to Master read-only, docs/adr/0006/0007...); this popup is just
// a new, focused entry point onto that same endpoint. ---

function masterChatOpenDecisionModal() {
  const row = MASTER_CHAT_STATE.row;
  if (!row) return;
  const review = boRowReview(row);
  const f3d = (review.form3Ds || [])[0] || null;
  const canPreview = f3d && f3d.storedFilename && boFileIsInlinePreviewable(f3d.fileName || f3d.storedFilename);

  let previewHtml;
  if (!f3d || !f3d.storedFilename) {
    previewHtml = `<div class="pc-modal-preview-placeholder">Belum ada file Form 3D yang diunggah.</div>`;
  } else if (canPreview) {
    previewHtml = `<iframe src="${boFilePreviewUrl(f3d.storedFilename, f3d.fileName)}"></iframe>`;
  } else {
    previewHtml = `<div class="pc-modal-preview-placeholder">Pratinjau tidak tersedia untuk tipe file ini. <a href="${boFileUrl(f3d.storedFilename, f3d.fileName)}" target="_blank" rel="noopener">Unduh file</a>.</div>`;
  }

  const overlay = document.createElement('div');
  overlay.className = 'master-chat-decision-overlay';
  overlay.id = 'masterChatDecisionOverlay';
  overlay.onclick = (e) => { if (e.target === overlay) masterChatCloseDecision(); };
  overlay.innerHTML = `
    <div class="modal-card pc-modal-card master-chat-decision-card">
      <div class="doc-preview-head">
        <h2>Keputusan Form 3D &mdash; ${pcEscapeHtml(row.bookNumber)}</h2>
        <button class="doc-preview-close" onclick="masterChatCloseDecision()" title="Tutup">&times;</button>
      </div>
      <div class="pc-modal-body">
        <div class="pc-modal-preview pc-modal-preview-visible">
          <label>Pratinjau Form 3D${f3d && f3d.value ? ` &mdash; ${pcEscapeHtml(f3d.value)}` : ''}</label>
          ${previewHtml}
        </div>
        <div class="ci-grid pc-modal-grid" style="grid-template-columns:1fr;padding-top:0;">
          <div class="ci-field">
            <label>Pesan (wajib untuk Reject)</label>
            <textarea id="masterChatDecisionMessage" placeholder="Tulis alasan (opsional)..."></textarea>
          </div>
        </div>
      </div>
      <div class="ci-actions">
        <button type="button" class="btn btn-outline" onclick="masterChatCloseDecision()">Batal</button>
        <button type="button" class="bor-btn bor-btn-danger-outline" onclick="masterChatDecide('REJECTED')">Reject</button>
        <button type="button" class="bor-btn bor-btn-solid" onclick="masterChatDecide('APPROVED')">Approve</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

function masterChatCloseDecision() {
  document.getElementById('masterChatDecisionOverlay')?.remove();
}

async function masterChatDecide(decision) {
  const bookNumber = MASTER_CHAT_STATE.bookNumber;
  if (!bookNumber) return;
  const messageInput = document.getElementById('masterChatDecisionMessage');
  const message = (messageInput ? messageInput.value : '').trim();
  if (decision === 'APPROVED' && !(await confirm('Setujui booking order ini? Semua dokumen Form 3D akan ditandai Valid.'))) return;
  try {
    const res = await apiFetch(scopedUrl(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/decision`), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, message }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const updated = await res.json();
    if (MASTER_CHAT_STATE.row) Object.assign(MASTER_CHAT_STATE.row, updated);
    masterChatCloseDecision();
    masterChatRenderPane();
    await masterChatLoadThreads();
    masterChatRefreshThreadListDom();
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal memproses keputusan: ' + err.message);
  }
}
