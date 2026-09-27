let notifPollTimer = null;

// Which of Master's two notification streams (see lib/notifications.js) is
// currently shown in the panel — irrelevant for Shipper, who only has 'operator'.
let NOTIF_CATEGORY = 'operator';
try {
  const savedCat = localStorage.getItem('pdpNotifCategory');
  if (savedCat === 'pengawasan' || savedCat === 'operator') NOTIF_CATEGORY = savedCat;
} catch (err) { /* private mode / blocked storage — default stands */ }

function notifEscapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s == null ? '' : s;
  return div.innerHTML;
}

function notifFmtTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Master's "submitted" notifications carry a bookNumber + customerId — clicking
// one jumps straight to that Booking Order's review page instead of just marking read.
// Shipper's "approved/rejected" notifications carry only a bookNumber — clicking
// one jumps to that same booking's review page in the customer's own Order Tunggal.
function notifClickAction(n) {
  if (currentUser?.role === 'master' && n.bookNumber && n.customerId) {
    return `markNotifRead(${n.id}); masterOpenNotifBooking(${n.customerId}, '${String(n.bookNumber).replace(/'/g, "\\'")}')`;
  }
  if (currentUser?.role !== 'master' && n.bookNumber) {
    return `markNotifRead(${n.id}); customerOpenNotifBooking('${String(n.bookNumber).replace(/'/g, "\\'")}')`;
  }
  return `markNotifRead(${n.id})`;
}

function renderNotifList(items) {
  const list = document.getElementById('notifList');
  if (!list) return;
  if (!items.length) {
    list.innerHTML = '<div class="notif-empty">Belum ada notifikasi.</div>';
    return;
  }
  list.innerHTML = items.map(n => `
    <div class="notif-item ${n.read ? '' : 'unread'}" onclick="${notifClickAction(n)}">
      <button type="button" class="notif-dismiss" onclick="dismissNotification(${n.id}, event)" aria-label="Hapus notifikasi" title="Hapus notifikasi">x</button>
      <div class="notif-item-content">
        <div class="notif-item-message">${notifEscapeHtml(n.message)}</div>
        <div class="notif-item-time">${notifFmtTime(n.createdAt)}</div>
      </div>
    </div>
  `).join('');
}

// Toggle only makes sense for Master (the only role with two streams) — hidden
// entirely for Shipper rather than shown disabled.
function notifUpdateTabsUI(categoryUnread) {
  const tabs = document.getElementById('notifTabs');
  if (!tabs) return;
  if (currentUser?.role !== 'master') { tabs.hidden = true; return; }
  tabs.hidden = false;
  tabs.querySelectorAll('.notif-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.category === NOTIF_CATEGORY);
  });
  ['operator', 'pengawasan'].forEach(cat => {
    const badge = document.getElementById(`notifTabBadge_${cat}`);
    if (!badge) return;
    const n = (categoryUnread && categoryUnread[cat]) || 0;
    badge.textContent = n > 9 ? '9+' : String(n);
    badge.hidden = !n;
  });
}

function setNotifCategory(category) {
  const next = category === 'pengawasan' ? 'pengawasan' : 'operator';
  if (next === NOTIF_CATEGORY) return;
  NOTIF_CATEGORY = next;
  try { localStorage.setItem('pdpNotifCategory', NOTIF_CATEGORY); } catch (err) {}
  loadNotifications();
}

async function loadNotifications() {
  if (!currentUser) return;
  try {
    const res = await apiFetch(window.API_ORIGIN + '/api/notifications?category=' + NOTIF_CATEGORY);
    if (!res.ok) return;
    const data = await res.json();
    renderNotifList(data.items || []);
    notifUpdateTabsUI(data.categoryUnread);
    const chatBadge = document.getElementById('chatNavBadge');
    if (chatBadge) {
      chatBadge.textContent = data.chatUnread > 9 ? '9+' : String(data.chatUnread || 0);
      chatBadge.hidden = !data.chatUnread;
    }
    const badge = document.getElementById('notifBadge');
    if (!badge) return;
    if (data.unreadCount > 0) {
      badge.textContent = data.unreadCount > 9 ? '9+' : String(data.unreadCount);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  } catch (err) {
    // apiFetch already redirects to login on 401; other errors just skip this poll tick.
  }
}

async function markNotifRead(id) {
  try {
    await apiFetch(`${window.API_ORIGIN}/api/notifications/${id}/read`, { method: 'POST' });
  } catch (err) {}
  loadNotifications();
}

async function dismissNotification(id, event) {
  event.stopPropagation();
  try {
    await apiFetch(`${window.API_ORIGIN}/api/notifications/${id}`, { method: 'DELETE' });
  } catch (err) {}
  loadNotifications();
}

async function dismissAllNotifications(event) {
  event.stopPropagation();
  try {
    await apiFetch(window.API_ORIGIN + '/api/notifications?category=' + NOTIF_CATEGORY, { method: 'DELETE' });
  } catch (err) {}
  loadNotifications();
}

function toggleNotifPanel() {
  const panel = document.getElementById('notifPanel');
  if (!panel) return;
  const willOpen = !panel.classList.contains('open');
  panel.classList.toggle('open', willOpen);
  if (willOpen) loadNotifications();
}

document.addEventListener('click', (e) => {
  const wrap = document.querySelector('.notif-wrap');
  if (wrap && !wrap.contains(e.target)) {
    document.getElementById('notifPanel')?.classList.remove('open');
  }
});

function startNotifPolling() {
  loadNotifications();
  if (notifPollTimer) clearInterval(notifPollTimer);
  notifPollTimer = setInterval(loadNotifications, 20000);
}
