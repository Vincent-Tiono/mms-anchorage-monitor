const WEATHER_API_BASE = window.API_ORIGIN + '/api/weather';
const ID_CENTER = [-2.5, 118];
const ID_ZOOM = 5;

const SEVERITY_COLOR = {
  Extreme: '#c62828',
  Severe: '#e65100',
  Moderate: '#f9a825',
  Minor: '#2e7d32',
  Unknown: '#78909c',
};

const SEVERITY_LABEL_ID = {
  Extreme: 'Ekstrem',
  Severe: 'Berat',
  Moderate: 'Sedang',
  Minor: 'Ringan',
  Unknown: 'Tidak Diketahui',
};

function severityColor(sev) {
  return SEVERITY_COLOR[sev] || SEVERITY_COLOR.Unknown;
}

function severityLabel(sev) {
  return SEVERITY_LABEL_ID[sev] || sev;
}

function fmtDateTime(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
}

function bmkgAttribution() {
  return `<div class="bmkg-attr">Sumber data: <strong>BMKG</strong> (Badan Meteorologi, Klimatologi, dan Geofisika)</div>`;
}

/* ---------------- Nowcast ---------------- */

let nowcastMap = null;
let nowcastLayer = null;

function nowcastCardHtml(item) {
  return `
    <div class="wx-alert-card" style="border-left-color:${severityColor(item.severity)}" data-cap-id="${item.capId}" onclick="wxSelectAlert('${item.capId}', this)">
      <div class="wx-alert-title">${item.title}</div>
      <div class="wx-alert-meta">${fmtDateTime(item.pubDate)} · ${item.author || 'BMKG'}</div>
    </div>
  `;
}

function wxNowcastPageHtml() {
  return `
    <div class="page-head">
      <h1>Peringatan Dini Cuaca (Nowcast)</h1>
      <div class="breadcrumb">${utilitasCrumbHtml()} <span class="current">/ Cuaca / Nowcast</span></div>
    </div>
    <div class="wx-legend">
      <span class="wx-legend-title">Tingkat Bahaya:</span>
      ${Object.keys(SEVERITY_COLOR).map(k => `<span class="wx-badge" style="background:${SEVERITY_COLOR[k]}">${severityLabel(k)}</span>`).join('')}
    </div>
    <div class="wx-layout">
      <div class="wx-list-col">
        <div class="wx-list-head" id="wxListHead">Memuat peringatan aktif…</div>
        <div class="wx-alert-list" id="wxAlertList"></div>
      </div>
      <div class="wx-map-col">
        <div id="wxMap" class="wx-map"></div>
        <div class="wx-detail" id="wxDetail">
          <div class="placeholder-box">Pilih peringatan di daftar untuk melihat detail dan area terdampak di peta.</div>
        </div>
      </div>
    </div>
    ${bmkgAttribution()}
  `;
}

function wxInitMap() {
  if (nowcastMap) { nowcastMap.remove(); nowcastMap = null; }
  nowcastMap = L.map('wxMap').setView(ID_CENTER, ID_ZOOM);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 18,
  }).addTo(nowcastMap);
  nowcastLayer = L.layerGroup().addTo(nowcastMap);
}

async function renderWeatherNowcast(contentEl) {
  contentEl.innerHTML = `<h1>Peringatan Dini Cuaca (Nowcast)</h1><div class="placeholder-box">Memuat…</div>`;
  try {
    const res = await apiFetch(`${WEATHER_API_BASE}/nowcast?lang=id`);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    contentEl.innerHTML = wxNowcastPageHtml();
    wxInitMap();

    const listEl = document.getElementById('wxAlertList');
    const headEl = document.getElementById('wxListHead');
    if (!data.items.length) {
      headEl.textContent = 'Tidak ada peringatan dini aktif saat ini.';
    } else {
      headEl.textContent = `${data.count} peringatan aktif di Indonesia`;
      listEl.innerHTML = data.items.map(nowcastCardHtml).join('');
      wxSelectAlert(data.items[0].capId, listEl.firstElementChild);
    }
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Peringatan Dini Cuaca (Nowcast)</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

async function wxSelectAlert(capId, cardEl) {
  document.querySelectorAll('.wx-alert-card').forEach(c => c.classList.remove('active'));
  cardEl?.classList.add('active');
  const detailEl = document.getElementById('wxDetail');
  detailEl.innerHTML = `<div class="placeholder-box">Memuat detail…</div>`;

  try {
    const res = await apiFetch(`${WEATHER_API_BASE}/nowcast/${capId}?lang=id`);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const d = await res.json();

    nowcastLayer.clearLayers();
    const bounds = [];
    d.areas.forEach(area => {
      area.polygons.forEach(poly => {
        if (!poly.length) return;
        L.polygon(poly, { color: severityColor(d.severity), weight: 2, fillOpacity: 0.35 }).addTo(nowcastLayer);
        poly.forEach(pt => bounds.push(pt));
      });
    });
    if (bounds.length) nowcastMap.fitBounds(bounds, { padding: [24, 24] });
    else nowcastMap.setView(ID_CENTER, ID_ZOOM);

    detailEl.innerHTML = `
      <div class="wx-detail-card">
        <span class="wx-badge" style="background:${severityColor(d.severity)}">${severityLabel(d.severity)}</span>
        <h3>${d.headline}</h3>
        <div class="wx-detail-row"><strong>Kejadian:</strong> ${d.event}</div>
        <div class="wx-detail-row"><strong>Urgensi:</strong> ${d.urgency} &nbsp; <strong>Kepastian:</strong> ${d.certainty}</div>
        <div class="wx-detail-row"><strong>Berlaku:</strong> ${fmtDateTime(d.effective)} – ${fmtDateTime(d.expires)}</div>
        <div class="wx-detail-row"><strong>Wilayah:</strong> ${d.areas.map(a => a.areaDesc).join(', ')}</div>
        <p class="wx-detail-desc">${(d.description || '').replace(/\n/g, '<br>')}</p>
        ${d.web ? `<a class="wx-infografik-link" href="${d.web}" target="_blank" rel="noopener">Lihat Infografik →</a>` : ''}
      </div>
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    detailEl.innerHTML = `<div class="placeholder-box">Gagal memuat detail: ${err.message}</div>`;
  }
}

/* ---------------- Forecast ---------------- */

let forecastMap = null;
let forecastMarker = null;

const WX_DEFAULT_ADM4 = '64.02.02.2004';

function wxForecastPageHtml() {
  return `
    <div class="page-head">
      <h1>Prakiraan Cuaca</h1>
      <div class="breadcrumb">${utilitasCrumbHtml()} <span class="current">/ Cuaca / Prakiraan</span></div>
    </div>
    <div class="wx-search-row">
      <div class="wx-autocomplete">
        <input type="text" id="wxPlaceInput" placeholder="Cari kota, kabupaten, kecamatan, atau provinsi…" autocomplete="off" oninput="wxOnPlaceInput()">
        <div class="wx-suggest-list" id="wxSuggestList"></div>
      </div>
    </div>
    <div id="wxForecastResult"><div class="placeholder-box">Cari nama kota/kabupaten/provinsi lalu pilih lokasi dari saran.</div></div>
    ${bmkgAttribution()}
  `;
}

let wxSelectedAdm4 = WX_DEFAULT_ADM4;
let wxSuggestTimer = null;
let wxSuggestReqId = 0;

async function renderWeatherForecast(contentEl) {
  contentEl.innerHTML = wxForecastPageHtml();
  document.getElementById('wxPlaceInput').value = 'Loa Kulu Kota, Loa Kulu, Kabupaten Kutai Kartanegara, Kalimantan Timur';
  await wxLoadForecast(wxSelectedAdm4);
}

document.addEventListener('click', (e) => {
  const wrap = document.querySelector('.wx-autocomplete');
  if (wrap && !wrap.contains(e.target)) {
    document.getElementById('wxSuggestList')?.classList.remove('open');
  }
});

function wxOnPlaceInput() {
  clearTimeout(wxSuggestTimer);
  const q = document.getElementById('wxPlaceInput').value.trim();
  const listEl = document.getElementById('wxSuggestList');
  if (q.length < 3) { listEl.classList.remove('open'); listEl.innerHTML = ''; return; }
  wxSuggestTimer = setTimeout(() => wxFetchSuggestions(q), 250);
}

async function wxFetchSuggestions(q) {
  const reqId = ++wxSuggestReqId;
  const listEl = document.getElementById('wxSuggestList');
  try {
    const res = await apiFetch(`${WEATHER_API_BASE}/wilayah?q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    if (reqId !== wxSuggestReqId) return;

    if (!data.items.length) {
      listEl.innerHTML = `<div class="wx-suggest-empty">Tidak ditemukan</div>`;
    } else {
      listEl.innerHTML = data.items.map(item => `
        <div class="wx-suggest-item" onclick='wxPickPlace(${JSON.stringify(item.adm4)}, ${JSON.stringify(item.label)})'>
          <div class="wx-suggest-main">${item.desa}, ${item.kecamatan}</div>
          <div class="wx-suggest-sub">${item.kotkab}, ${item.provinsi}</div>
        </div>
      `).join('');
    }
    listEl.classList.add('open');
  } catch (err) {
    if (err.message === 'unauthorized') return;
  }
}

function wxPickPlace(adm4, label) {
  document.getElementById('wxPlaceInput').value = label;
  document.getElementById('wxSuggestList').classList.remove('open');
  wxSelectedAdm4 = adm4;
  wxLoadForecast(adm4);
}

function wxFindCurrentSlot(days, timezone) {
  const flat = days.flat();
  if (!flat.length) return null;
  const nowInTz = new Date(new Date().toLocaleString('en-US', { timeZone: timezone || 'Asia/Jakarta' }));
  let best = flat[0];
  let bestDiff = Infinity;
  for (const slot of flat) {
    const t = new Date((slot.local_datetime || '').replace(' ', 'T'));
    const diff = Math.abs(t - nowInTz);
    if (diff < bestDiff) { bestDiff = diff; best = slot; }
  }
  return best;
}

const WIND_DIR_ID = {
  N: 'Utara', NNE: 'Utara-Timur Laut', NE: 'Timur Laut', ENE: 'Timur-Timur Laut',
  E: 'Timur', ESE: 'Timur-Tenggara', SE: 'Tenggara', SSE: 'Selatan-Tenggara',
  S: 'Selatan', SSW: 'Selatan-Barat Daya', SW: 'Barat Daya', WSW: 'Barat-Barat Daya',
  W: 'Barat', WNW: 'Barat-Barat Laut', NW: 'Barat Laut', NNW: 'Utara-Barat Laut',
};

// fixed 16-point bearings — keyed on the same discrete compass letters as the label,
// so the arrow always matches the text it sits next to (BMKG's wd_deg is continuous
// and can point a few degrees off the rounded-to-16-point wd label, e.g. "Utara" at 337°)
const WIND_DIR_DEG = {
  N: 0, NNE: 22.5, NE: 45, ENE: 67.5,
  E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
  S: 180, SSW: 202.5, SW: 225, WSW: 247.5,
  W: 270, WNW: 292.5, NW: 315, NNW: 337.5,
};

// BMKG's ws is always km/h (no unit option in the API); show knots, the marine standard
function wxKnots(kmh) {
  return Number.isFinite(kmh) ? (kmh / 1.852).toFixed(1) : '-';
}

function wxMetricHtml(label, valueHtml, subHtml) {
  return `
    <div class="wx-metric">
      <span class="wx-metric-label">${label}</span>
      <div class="wx-metric-value${subHtml ? '' : ' wx-metric-value-lg'}">${valueHtml}</div>
      ${subHtml ? `<div class="wx-metric-sub">${subHtml}</div>` : ''}
    </div>
  `;
}

function wxNowHtml(slot, timezone) {
  if (!slot) return '';
  const time = new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit', minute: '2-digit', timeZone: timezone || 'Asia/Jakarta',
  });

  const humidityMetric = wxMetricHtml('Kelembapan', `${slot.hu ?? '-'}<span class="wx-metric-unit">%</span>`);

  const windDeg = WIND_DIR_DEG[slot.wd] ?? (Number.isFinite(slot.wd_deg) ? slot.wd_deg : null);
  const windArrow = windDeg != null
    ? `<span class="wx-metric-arrow" style="transform:rotate(${(windDeg + 180) % 360}deg)">↑</span>` : '';
  const windMetric = wxMetricHtml('Angin',
    `${wxKnots(slot.ws)}<span class="wx-metric-unit">kt</span>`,
    `<span>${WIND_DIR_ID[slot.wd] || slot.wd || '-'}</span>${windArrow}`);

  const visMetric = wxMetricHtml('Jarak Pandang',
    `${(slot.vs_text || '-').replace('km', '').trim()}<span class="wx-metric-unit">km</span>`);

  return `
    <div class="wx-now">
      <img src="${(slot.image || '').replace(/ /g, '%20')}" alt="${slot.weather_desc || ''}" class="wx-now-icon">
      <div class="wx-now-main">
        <div class="wx-now-temp">${slot.t ?? '-'}°C</div>
        <div class="wx-now-desc">${slot.weather_desc || '-'}</div>
        <div class="wx-now-time">Cuaca saat ini · pukul ${time} waktu setempat</div>
      </div>
      <div class="wx-now-metrics">${humidityMetric}${windMetric}${visMetric}</div>
    </div>
  `;
}

function wxTlCell(html, i, dayStartSet, extraClass) {
  const cls = ['wx-tl-cell', extraClass, dayStartSet.has(i) ? 'wx-tl-daystart' : ''].filter(Boolean).join(' ');
  return `<div class="${cls}">${html}</div>`;
}

function wxTimelineHtml(days) {
  const flat = days.flat();
  const totalCols = flat.length;
  if (!totalCols) return '';

  const dayStartSet = new Set();
  let cursor = 0;
  const dayHeaderCells = days.map(day => {
    const isFirst = cursor === 0;
    if (!isFirst) dayStartSet.add(cursor);
    const label = day[0]?.local_datetime
      ? new Date(day[0].local_datetime.replace(' ', 'T')).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
      : '';
    const cell = `<div class="wx-tl-day-cell${isFirst ? '' : ' wx-tl-daystart'}" style="grid-column: span ${day.length}">${label}</div>`;
    cursor += day.length;
    return cell;
  }).join('');

  const hourRow = flat.map((s, i) =>
    wxTlCell((s.local_datetime || '').slice(11, 16).replace(':', '.'), i, dayStartSet)).join('');

  const iconRow = flat.map((s, i) =>
    wxTlCell(`<img class="wx-tl-icon" src="${(s.image || '').replace(/ /g, '%20')}" alt="${s.weather_desc || ''}">`, i, dayStartSet)).join('');
  const tempRow = flat.map((s, i) => wxTlCell(`${s.t ?? '-'}°`, i, dayStartSet, 'wx-tl-temp')).join('');
  const humRow = flat.map((s, i) => wxTlCell(`${s.hu ?? '-'}%`, i, dayStartSet, 'wx-tl-hum')).join('');

  const windSpeedRow = flat.map((s, i) =>
    wxTlCell(`${wxKnots(s.ws)}<span class="wx-tl-unit">kt</span>`, i, dayStartSet, 'wx-tl-wind-speed')).join('');
  const windDirRow = flat.map((s, i) => {
    const deg = WIND_DIR_DEG[s.wd] ?? (Number.isFinite(s.wd_deg) ? s.wd_deg : null);
    const arrow = deg != null ? `<span class="wx-metric-arrow" style="transform:rotate(${(deg + 180) % 360}deg)">↑</span>` : '';
    return wxTlCell(`<span>${WIND_DIR_ID[s.wd] || s.wd || '-'}</span>${arrow}`, i, dayStartSet, 'wx-tl-wind-dir');
  }).join('');

  const visRow = flat.map((s, i) => wxTlCell(s.vs_text || '-', i, dayStartSet, 'wx-tl-vis')).join('');

  return `
    <div class="wx-tl-wrap">
      <div class="wx-tl-scroll">
        <div class="wx-tl-inner" style="--wx-tl-cols:${totalCols}">
          <div class="wx-tl-row wx-tl-day-row">${dayHeaderCells}</div>
          <div class="wx-tl-row wx-tl-hour-row">${hourRow}</div>

          <div class="wx-tl-section-label">CUACA, SUHU, KELEMBAPAN</div>
          <div class="wx-tl-row">${iconRow}</div>
          <div class="wx-tl-row">${tempRow}</div>
          <div class="wx-tl-row">${humRow}</div>

          <div class="wx-tl-section-label">ANGIN</div>
          <div class="wx-tl-row">${windSpeedRow}</div>
          <div class="wx-tl-row">${windDirRow}</div>

          <div class="wx-tl-section-label">JARAK PANDANG</div>
          <div class="wx-tl-row">${visRow}</div>
        </div>
      </div>
    </div>
  `;
}

async function wxLoadForecast(adm4) {
  const resultEl = document.getElementById('wxForecastResult');
  resultEl.innerHTML = `<div class="placeholder-box">Memuat…</div>`;

  try {
    const res = await apiFetch(`${WEATHER_API_BASE}/forecast?adm4=${encodeURIComponent(adm4)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `API ${res.status}`);

    const lok = data.lokasi || {};
    const days = data.data?.[0]?.cuaca || [];
    const currentSlot = wxFindCurrentSlot(days, lok.timezone);

    resultEl.innerHTML = `
      <div class="wx-location-card">
        <div class="wx-location-left">
          <div class="wx-location-name">${lok.desa || '-'}, ${lok.kecamatan || '-'}</div>
          <div class="wx-location-sub">${lok.kotkab || '-'}, ${lok.provinsi || '-'}</div>
          ${wxNowHtml(currentSlot, lok.timezone)}
        </div>
        <div id="wxForecastMap" class="wx-map wx-map-small"></div>
      </div>
      ${wxTimelineHtml(days)}
    `;

    if (forecastMap) { forecastMap.remove(); forecastMap = null; }
    if (lok.lat != null && lok.lon != null) {
      forecastMap = L.map('wxForecastMap').setView([lok.lat, lok.lon], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(forecastMap);
      forecastMarker = L.marker([lok.lat, lok.lon]).addTo(forecastMap).bindPopup(lok.desa || 'Lokasi');
    }
  } catch (err) {
    if (err.message === 'unauthorized') return;
    resultEl.innerHTML = `<div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}
