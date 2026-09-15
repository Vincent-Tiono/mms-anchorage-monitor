const pages = {
  dashboard: () => `
    <h1>Aplikasi Prima Dermaga Perkasa</h1>
    <div class="card">
      <div class="card-row">Hi there, ${currentUser?.name || currentUser?.email || ''}</div>
    </div>
  `,
  'partner-cooperation': placeholder('Partner Cooperation'),
  'approval-history': placeholder('Approval History'),
  settings: placeholder('Settings'),
  support: placeholder('Support'),
};

function placeholder(title) {
  return `
    <h1>${title}</h1>
    <div class="placeholder-box">${title} module — placeholder, content coming soon.</div>
  `;
}

function showPage(page, el) {
  document.querySelectorAll('.nav-item, .subitem').forEach(i => i.classList.remove('active'));
  el.classList.add('active');

  if (page === 'general-information') {
    renderCompanyInformation(document.getElementById('content'));
    return;
  }
  if (page === 'document') {
    renderDocuments(document.getElementById('content'));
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
  if (page === 'booking-single-order') {
    renderBookingSingleOrder(document.getElementById('content'));
    return;
  }
  if (page === 'booking-join-cargo') {
    renderBookingJoinCargo(document.getElementById('content'));
    return;
  }
  const content = pages[page];
  document.getElementById('content').innerHTML = typeof content === 'function' ? content() : content;
}

function toggleData() {
  document.getElementById('dataSubmenu').classList.toggle('open');
  document.getElementById('dataChevron').classList.toggle('open');
}

function toggleWeather() {
  document.getElementById('weatherSubmenu').classList.toggle('open');
  document.getElementById('weatherChevron').classList.toggle('open');
}

function toggleUtilitas() {
  document.getElementById('utilitasSubmenu').classList.toggle('open');
  document.getElementById('utilitasChevron').classList.toggle('open');
}

function toggleBookingOrder() {
  document.getElementById('bookingOrderSubmenu').classList.toggle('open');
  document.getElementById('bookingOrderChevron').classList.toggle('open');
}

function toggleRegular() {
  document.getElementById('regularSubmenu').classList.toggle('open');
  document.getElementById('regularChevron').classList.toggle('open');
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('collapsed');
}

function showApp() {
  document.getElementById('authRoot').innerHTML = '';
  document.getElementById('appRoot').style.display = '';
  showPage('dashboard', document.querySelector('.nav-item[data-page="dashboard"]'));
}
