// Utilitas hub: one big card per general-purpose tool. Each card opens the tool's
// own page via showPage(), which keeps the LAINNYA "Utilitas" sidebar item active.
const UTILITAS_TOOLS = [
  {
    page: 'weather-nowcast',
    title: 'Peringatan Dini Cuaca (Nowcast)',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  },
  {
    page: 'weather-forecast',
    title: 'Prakiraan Cuaca',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M20 12h2"/><path d="M19.07 4.93l-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/></svg>',
  },
  {
    page: 'jisdor-kurs',
    title: 'Jisdor & Kurs',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
  },
];

// Clickable first crumb on each tool page, back to the hub.
function utilitasCrumbHtml() {
  return '<a class="crumb-link" href="#" onclick="showPage(\'utilitas\', null); return false;">Utilitas</a>';
}

function renderUtilitas(contentEl) {
  const cards = UTILITAS_TOOLS.map(t => `
    <div class="util-card" data-page="${t.page}" onclick="showPage('${t.page}', null)">
      <span class="util-card-icon">${t.icon}</span>
      <span class="util-card-title">${escapeHtml(t.title)}</span>
    </div>`).join('');
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Utilitas</h1>
    </div>
    <div class="util-grid">${cards}</div>
  `;
  contentEl.querySelectorAll('.util-card').forEach(wireDragOut);
}
