// Captured at parse time — app.js runs after the sidebar markup exists in the DOM.
const CUSTOMER_SIDEBAR_NAV_HTML = document.querySelector('.nav').innerHTML;

const pages = {
  settings: placeholder('Pengaturan'),
  support: placeholder('Dukungan'),
};

function placeholder(title) {
  return `
    <h1>${title}</h1>
    <div class="placeholder-box">Modul ${title} — placeholder, konten segera hadir.</div>
  `;
}

// Utilitas hub + the tool pages its cards open. All four keep the LAINNYA "Utilitas"
// sidebar item highlighted, since the tools have no sidebar item of their own.
const UTILITAS_PAGES = ['utilitas', 'weather-nowcast', 'weather-forecast', 'jisdor-kurs'];

function showPage(page, el) {
  document.querySelectorAll('.nav-item, .subitem').forEach(i => i.classList.remove('active'));
  const navEl = UTILITAS_PAGES.includes(page) ? document.querySelector('.sidebar-others [data-page="utilitas"]') : el;
  navEl?.classList.add('active');

  if (page === 'utilitas') {
    renderUtilitas(document.getElementById('content'));
    return;
  }
  if (page === 'dashboard') {
    renderCustomerDashboard(document.getElementById('content'));
    return;
  }
  if (page === 'general-information') {
    renderCompanyInformation(document.getElementById('content'));
    return;
  }
  if (page === 'document') {
    renderDocuments(document.getElementById('content'));
    return;
  }
  if (page === 'partner-cooperation') {
    renderPartnerCooperation(document.getElementById('content'));
    return;
  }
  if (page === 'weather-nowcast') {
    renderWeatherNowcast(document.getElementById('content'));
    return;
  }
  if (page === 'weather-forecast') {
    renderWeatherForecast(document.getElementById('content'));
    return;
  }
  if (page === 'jisdor-kurs') {
    renderJisdorKurs(document.getElementById('content'));
    return;
  }
  if (page === 'booking-single-order') {
    renderBookingSingleOrder(document.getElementById('content'));
    return;
  }
  if (page === 'booking-join-cargo') {
    renderBookingJoinCargo(document.getElementById('content'));
    return;
  }
  if (page === 'operation') {
    renderOperation(document.getElementById('content'));
    return;
  }
  if (page === 'customer-chat') {
    renderCustomerChatList(document.getElementById('content'));
    return;
  }
  if (page === 'vessel-scheduler') {
    renderVesselScheduler(document.getElementById('content'));
    return;
  }
  const content = pages[page];
  document.getElementById('content').innerHTML = typeof content === 'function' ? content() : content;
}

function toggleData() {
  document.getElementById('dataSubmenu').classList.toggle('open');
  document.getElementById('dataChevron').classList.toggle('open');
}

function toggleBookingOrder() {
  document.getElementById('bookingOrderSubmenu').classList.toggle('open');
  document.getElementById('bookingOrderChevron').classList.toggle('open');
}

function toggleRegular() {
  document.getElementById('regularSubmenu').classList.toggle('open');
  document.getElementById('regularChevron').classList.toggle('open');
}

const MOBILE_SIDEBAR_QUERY = window.matchMedia('(max-width: 768px)');

function setMobileSidebarOpen(open) {
  document.getElementById('sidebar').classList.toggle('mobile-open', open);
  document.getElementById('sidebarBackdrop').classList.toggle('show', open);
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (MOBILE_SIDEBAR_QUERY.matches) {
    sidebar.classList.remove('collapsed');
    setMobileSidebarOpen(!sidebar.classList.contains('mobile-open'));
    return;
  }
  sidebar.classList.toggle('collapsed');
}

// Close the mobile drawer after navigating to a page.
document.addEventListener('click', e => {
  if (MOBILE_SIDEBAR_QUERY.matches && e.target.closest('#sidebar [data-page]')) setMobileSidebarOpen(false);
});
MOBILE_SIDEBAR_QUERY.addEventListener('change', e => { if (!e.matches) setMobileSidebarOpen(false); });

function pageUrl(page) {
  return `${location.origin}${location.pathname}?page=${encodeURIComponent(page)}`;
}

function openPageInNewWindow(page) {
  window.open(pageUrl(page), '_blank');
}

function wireDragOut(el) {
  el.draggable = true;
  el.addEventListener('dragstart', e => {
    const url = pageUrl(el.dataset.page);
    // text/plain drives our own in-page drop zone (below); text/uri-list
    // (and an <a> in text/html) is what Chrome reads when the item is
    // dropped on its actual tab strip/new-tab button - without it, Chrome
    // doesn't see a link and falls back to Google-searching the dropped
    // text instead of opening the URL.
    e.dataTransfer.setData('text/uri-list', url);
    e.dataTransfer.setData('text/html', `<a href="${url}">${el.textContent.trim()}</a>`);
    e.dataTransfer.setData('text/plain', el.dataset.page);
    e.dataTransfer.effectAllowed = 'copy';
    el.classList.add('dragging');
  });
  el.addEventListener('dragend', () => el.classList.remove('dragging'));
}

function initSidebarDragOut() {
  const main = document.querySelector('.main');
  document.querySelectorAll('.nav-item[data-page], .subitem[data-page]').forEach(el => {
    if (!el.dataset.dragOutWired) {
      el.dataset.dragOutWired = 'true';
      wireDragOut(el);
    }
  });
  if (main.dataset.dragWired) return;
  main.dataset.dragWired = 'true';
  main.addEventListener('dragover', e => {
    if (e.dataTransfer.types.includes('text/plain')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      main.classList.add('drag-target');
    }
  });
  main.addEventListener('dragleave', e => {
    if (e.target === main) main.classList.remove('drag-target');
  });
  main.addEventListener('drop', e => {
    e.preventDefault();
    main.classList.remove('drag-target');
    const page = e.dataTransfer.getData('text/plain');
    if (page) openPageInNewWindow(page);
  });
}

// LAINNYA lives outside .nav, so it survives a role switch (logout then login as
// the other role without a reload) — drop whichever role's Chat item is there
// before adding this one. The badge is filled by loadNotifications()'s chatUnread.
function ensureSidebarChatItem(page, onclick) {
  const othersLabel = document.querySelector('.sidebar-others-label');
  if (!othersLabel) return;
  document.querySelectorAll('.sidebar-others [data-chat-nav]').forEach(el => el.remove());
  const chatItem = document.createElement('div');
  chatItem.className = 'nav-item';
  chatItem.dataset.page = page;
  chatItem.dataset.chatNav = '';
  chatItem.onclick = onclick;
  chatItem.innerHTML = `<span class="nav-icon">${MASTER_KPI_ICONS.chat}</span><span class="nav-label"> Chat</span><span class="nav-chat-badge" id="chatNavBadge" hidden></span>`;
  othersLabel.after(chatItem);
}

function showApp() {
  document.getElementById('authRoot').innerHTML = '';
  document.getElementById('appRoot').style.display = '';
  startNotifPolling();
  // Master (Bea Cukai) gets its own navy/gold header + sidebar theme; a role switch without reload flips it back.
  document.body.classList.toggle('role-master', currentUser?.role === 'master');
  if (currentUser?.role === 'master') {
    document.querySelector('.nav').innerHTML = masterSidebarNavHtml();
    ensureSidebarChatItem('master-chat', () => renderMasterChatList(document.getElementById('content')));
    initSidebarDragOut();
    const requestedPage = new URLSearchParams(location.search).get('page');
    const renderer = requestedPage && MASTER_PAGE_RENDERERS[requestedPage];
    if (renderer) {
      renderer(document.getElementById('content'));
    } else {
      masterShowBeranda();
    }
  } else {
    document.querySelector('.nav').innerHTML = CUSTOMER_SIDEBAR_NAV_HTML;
    ensureSidebarChatItem('customer-chat', function () { showPage('customer-chat', this); });
    initSidebarDragOut();
    const requestedPage = new URLSearchParams(location.search).get('page');
    const target = requestedPage && document.querySelector(`[data-page="${requestedPage}"]`);
    if (requestedPage && UTILITAS_PAGES.includes(requestedPage)) {
      showPage(requestedPage, null);
    } else if (target) {
      showPage(requestedPage, target);
    } else {
      showPage('dashboard', document.querySelector('.nav-item[data-page="dashboard"]'));
    }
  }
}

// Topbar clock: date + time in the browser's current time zone
(function initTopbarClock() {
  const dateEl = document.getElementById('topbarClockDate');
  const timeEl = document.getElementById('topbarClockTime');
  if (!dateEl || !timeEl) return;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const idZones = { 'Asia/Jakarta': 'WIB', 'Asia/Pontianak': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };
  const dateFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const timeFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
  const tzFmt = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' });
  const panelDateEl = document.getElementById('clockPanelDate');
  const panelTimeEl = document.getElementById('clockPanelTime');
  function tick() {
    const now = new Date();
    const abbr = idZones[tz] || tzFmt.formatToParts(now).find(p => p.type === 'timeZoneName').value;
    dateEl.textContent = dateFmt.format(now);
    timeEl.textContent = timeFmt.format(now).replace('.', ':') + ' ' + abbr;
    if (panelDateEl) panelDateEl.textContent = dateEl.textContent;
    if (panelTimeEl) panelTimeEl.textContent = timeEl.textContent;
  }
  tick();
  setInterval(tick, 1000);
})();

// Narrow screens hide the inline date/time; the calendar icon opens it as a popover like the notification panel.
function toggleClockPanel() {
  document.getElementById('clockPanel')?.classList.toggle('open');
}
document.addEventListener('click', e => {
  const clock = document.getElementById('topbarClock');
  if (clock && !clock.contains(e.target)) document.getElementById('clockPanel')?.classList.remove('open');
});

// Print areas (Booking Order document, Discharge Monitoring report) live directly under
// <body> because the print stylesheet hides .app. Only one may hold content at a time,
// otherwise printing one report after the other overlaps them.
function pdpPrintArea(id) {
  const all = [...document.querySelectorAll('#' + id)];
  const el = all.find(n => n.parentElement === document.body) || all[0];
  if (!el) return null;
  if (el.parentElement !== document.body) document.body.appendChild(el);
  all.forEach(n => { if (n !== el) n.remove(); });
  document.querySelectorAll('.bor-print-only, .dm-print-only').forEach(n => { if (n !== el) n.innerHTML = ''; });
  return el;
}
// Browsers use document.title as the default "Save as PDF" file name.
let pdpOriginalTitle = null;
// Joins the non-empty parts into a file-name-safe "A - B - C" string.
function pdpFileName(...parts) {
  return parts.filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
}
// Local-date YYYY-MM-DD, for stamping export file names.
function pdpTodayStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function pdpSetPrintTitle(...parts) {
  if (pdpOriginalTitle === null) pdpOriginalTitle = document.title;
  const name = pdpFileName(...parts);
  if (name) document.title = name;
}
window.addEventListener('afterprint', () => {
  document.querySelectorAll('.bor-print-only, .dm-print-only').forEach(n => { n.innerHTML = ''; });
  if (pdpOriginalTitle !== null) { document.title = pdpOriginalTitle; pdpOriginalTitle = null; }
});
