// Shipper Chat module — the Shipper-side mirror of masterChat.js (CONTEXT.md
// "Chat inbox"): this Shipper's own Booking Order threads in one inbox, including
// empty ones on orders awaiting/holding a Master decision so a thread can be
// started from here. Same Percakapan data and endpoints as the per-order chat
// popup (borChatMessagesHtml, POST /:bookNumber/chat, /:bookNumber/chat/read) —
// a new surface onto the same threads, not a new chat backend. Reuses the
// .master-chat-* layout classes as-is. No decision action here: the Shipper's
// next step is always the order itself ("Buka Booking Order").

const CUSTOMER_CHAT_API_BASE = BO_API_BASE + '/chats';
let CUSTOMER_CHAT_THREADS = [];
const CUSTOMER_CHAT_STATE = { bookNumber: null, row: null };

async function renderCustomerChatList(contentEl) {
  CUSTOMER_CHAT_STATE.bookNumber = null;
  CUSTOMER_CHAT_STATE.row = null;
  const headHtml = `
    <div class="page-head">
      <h1>Chat</h1>
      <div class="breadcrumb">Lainnya <span class="current">/ Chat</span></div>
    </div>
  `;
  contentEl.innerHTML = `<div class="master-chat-page">${headHtml}<div class="placeholder-box">Memuat…</div></div>`;
  try {
    await customerChatLoadThreads();
    contentEl.innerHTML = `
      <div class="master-chat-page">
        ${headHtml}
        <div class="master-chat-layout">
          <div class="master-chat-threads" id="customerChatThreadList">${customerChatThreadListHtml()}</div>
          <div class="master-chat-pane" id="customerChatPane">${masterChatEmptyPaneHtml()}</div>
        </div>
      </div>
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Chat</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

async function customerChatLoadThreads() {
  const res = await apiFetch(CUSTOMER_CHAT_API_BASE);
  if (!res.ok) throw new Error(`API ${res.status}`);
  CUSTOMER_CHAT_THREADS = await res.json();
}

function customerChatThreadListHtml() {
  if (!CUSTOMER_CHAT_THREADS.length) return `<div class="notif-empty">Belum ada percakapan.</div>`;
  return CUSTOMER_CHAT_THREADS.map(t => {
    const active = CUSTOMER_CHAT_STATE.bookNumber === t.bookNumber;
    const pillClass = MASTER_CHAT_STATUS_PILL[t.status] || 'status-pending';
    return `
    <div class="notif-item master-chat-thread-item ${t.unreadCount ? 'unread' : ''} ${active ? 'master-chat-thread-active' : ''}"
      onclick="customerChatOpenThread('${String(t.bookNumber).replace(/'/g, "\\'")}')">
      <div class="master-chat-thread-head">
        <span class="master-chat-thread-name">${pcEscapeHtml(t.vessel || t.bookNumber)}</span>
        ${t.unreadCount ? `<span class="master-chat-thread-badge">${t.unreadCount > 9 ? '9+' : t.unreadCount}</span>` : ''}
      </div>
      <div class="master-chat-thread-sub">${pcEscapeHtml(t.bookNumber)} <span class="status-pill ${pillClass}">${pcEscapeHtml(t.status)}</span></div>
      <div class="notif-item-message">${t.messageCount ? pcEscapeHtml(masterChatSnippet(t.lastMessage)) : '<em>Belum ada pesan — mulai percakapan.</em>'}</div>
      ${t.lastAt ? `<div class="notif-item-time">${notifFmtTime(t.lastAt)}</div>` : ''}
    </div>
  `;
  }).join('');
}

function customerChatRefreshThreadListDom() {
  const listEl = document.getElementById('customerChatThreadList');
  if (listEl) listEl.innerHTML = customerChatThreadListHtml();
}

async function customerChatOpenThread(bookNumber) {
  CUSTOMER_CHAT_STATE.bookNumber = bookNumber;
  customerChatRefreshThreadListDom();

  const paneEl = document.getElementById('customerChatPane');
  if (paneEl) paneEl.innerHTML = `<div class="master-chat-empty-pane">Memuat…</div>`;
  try {
    const res = await apiFetch(BO_API_BASE);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const rows = await res.json();
    const row = rows.find(r => r.bookNumber === bookNumber);
    if (!row) throw new Error('Booking order tidak ditemukan.');
    BO_DATA = rows;
    CUSTOMER_CHAT_STATE.row = row;
    customerChatRenderPane();
    await customerChatMarkRead(bookNumber);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    if (paneEl) paneEl.innerHTML = `<div class="master-chat-empty-pane">Gagal memuat: ${err.message}</div>`;
  }
}

function customerChatRenderPane() {
  const row = CUSTOMER_CHAT_STATE.row;
  const paneEl = document.getElementById('customerChatPane');
  if (!paneEl || !row) return;
  const messages = boRowReview(row).chatMessages || [];
  const pillClass = MASTER_CHAT_STATUS_PILL[row.status] || 'status-pending';
  const canceled = row.status === 'CANCELED';
  const bookArg = String(row.bookNumber).replace(/'/g, "\\'");

  paneEl.innerHTML = `
    <div class="master-chat-pane-head">
      <div>
        <div class="master-chat-pane-title">${pcEscapeHtml(row.vessel || row.bookNumber)}</div>
        <div class="master-chat-pane-sub">${pcEscapeHtml(row.bookNumber)} <span class="status-pill ${pillClass}">${pcEscapeHtml(row.status)}</span></div>
      </div>
      <button type="button" class="bor-btn bor-btn-solid" onclick="customerOpenNotifBooking('${bookArg}')">Buka Booking Order</button>
    </div>
    <div class="bor-chat-list" id="customerChatMessages">${borChatMessagesHtml(messages, row.chatRead)}</div>
    <div class="bor-chat-input-row">
      <input type="text" id="customerChatInput" ${canceled ? 'disabled placeholder="Booking order dibatalkan."' : 'placeholder="Tulis pesan..."'} onkeydown="if (event.key === 'Enter') customerChatSend()">
      <button type="button" class="bor-btn bor-btn-solid" onclick="customerChatSend()" ${canceled ? 'disabled' : ''}>Kirim</button>
    </div>
  `;
  const listEl = document.getElementById('customerChatMessages');
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
}

async function customerChatSend() {
  const input = document.getElementById('customerChatInput');
  const text = (input ? input.value : '').trim();
  const bookNumber = CUSTOMER_CHAT_STATE.bookNumber;
  if (!text || !bookNumber) return;
  try {
    const res = await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const { chatMessages } = await res.json();
    if (CUSTOMER_CHAT_STATE.row) boRowReview(CUSTOMER_CHAT_STATE.row).chatMessages = chatMessages;
    const listEl = document.getElementById('customerChatMessages');
    if (listEl) { listEl.innerHTML = borChatMessagesHtml(chatMessages, CUSTOMER_CHAT_STATE.row?.chatRead); listEl.scrollTop = listEl.scrollHeight; }
    if (input) input.value = '';
    // A first message moves an empty thread up out of the bottom group.
    const t = CUSTOMER_CHAT_THREADS.find(x => x.bookNumber === bookNumber);
    if (t) {
      const last = chatMessages[chatMessages.length - 1];
      Object.assign(t, { lastMessage: last.text, lastSenderRole: last.senderRole, lastAt: last.at, messageCount: chatMessages.length });
      customerChatRefreshThreadListDom();
    }
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal mengirim pesan: ' + err.message);
  }
}

// Opening a thread auto-marks it read — best-effort, a failure here shouldn't
// block viewing the conversation. Read state is per customer_id, so this clears
// it for every teammate on the same Shipper.
async function customerChatMarkRead(bookNumber) {
  try {
    await apiFetch(`${BO_API_BASE}/${encodeURIComponent(bookNumber)}/chat/read`, { method: 'POST' });
    const t = CUSTOMER_CHAT_THREADS.find(x => x.bookNumber === bookNumber);
    if (t) t.unreadCount = 0;
    customerChatRefreshThreadListDom();
    loadNotifications();
  } catch (err) { /* best-effort */ }
}
