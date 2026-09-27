const DM_API = window.API_ORIGIN + '/api/booking-order/master-list';
const DM_CANVAS_W = 640;
const DM_CANVAS_H = 360;

const DM_ANGLES = [
  { key: 'barge', label: 'Barge Hold — Grab Crane', code: 'CAM-01' },
  { key: 'conveyor', label: 'Conveyor / Chute', code: 'CAM-02' },
  { key: 'mothervessel', label: 'Mother Vessel Hold', code: 'CAM-03' },
  { key: 'weighbridge', label: 'Weighbridge / Scale', code: 'CAM-04' },
];

const DM_LOG_POOL = [
  'Grab crane cycle completed — load transferred to conveyor.',
  'Conveyor belt running nominal, no blockage detected.',
  'Weighbridge reading synced with cumulative tonnage.',
  'Barge draft reading stable, no listing detected.',
  'Mother vessel hold level within expected range.',
  'CCTV signal check — all 4 angles nominal.',
  'No anomalies detected in this monitoring interval.',
  'Operator confirmed cargo discharge on schedule.',
];

let DM_TARGETS = [];
let DM_STATE = null;
let DM_TIMERS = [];

function dmHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function dmFormatTons(n) {
  return Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 });
}

function dmFormatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

// Mode Pemantauan (CONTEXT.md) is derived from the order's Crane Type, never stored:
// FLF/FC assigned -> CCTV (cameras live on the rig), per barge trip. No Crane Type on a
// Gear vessel -> Foto Surveyor, per Booking Order. Gearless with no Crane Type can't load
// yet -> 'pending' (awaiting partner assignment).
function dmMonitoringMode(row) {
  const craneType = (row.review && row.review.partner && row.review.partner.craneType) || '';
  if (craneType) return 'cctv';
  return String(row.vesselType || '').toUpperCase() === 'GEARLESS' ? 'pending' : 'foto';
}

function dmBuildTargets(rows) {
  const targets = [];
  rows.forEach(row => {
    const mode = dmMonitoringMode(row);
    const barges = (row.review && Array.isArray(row.review.barges)) ? row.review.barges : [];
    if (mode === 'cctv') {
      const craneType = row.review.partner.craneType;
      barges.forEach((b, i) => {
        targets.push({
          mode,
          id: `${row.customerId}-${row.bookNumber}-${i}`,
          customerName: row.customerName,
          bookNumber: row.bookNumber,
          vessel: row.vessel,
          craneType,
          tug: b.tug,
          barge: b.barge,
          dep: b.dep,
        });
      });
      return;
    }
    // Loading only happens after approval, so the non-CCTV modes list APPROVED orders only.
    if (row.status !== 'APPROVED') return;
    targets.push({
      mode,
      id: `${row.customerId}-${row.bookNumber}-${mode}`,
      customerName: row.customerName,
      bookNumber: row.bookNumber,
      vessel: row.vessel,
      vesselType: row.vesselType,
      eta: row.eta,
      mulaiMuatAt: row.mulaiMuatAt,
      selesaiMuatAt: row.selesaiMuatAt,
      surveyor: row.surveyor,
      surveyorPic: (row.review && row.review.surveyorPic && row.review.surveyorPic.name) || '',
      loadingPoint: (row.detail && row.detail.loadingPoint) || '',
      aktual: barges.reduce((s, b) => s + (Number(b.aktual) || 0), 0),
      loadedTrips: barges.filter(b => Number(b.aktual) > 0).length,
      bargeCount: barges.length,
    });
  });
  return targets;
}

function dmTargetOptionLabel(t) {
  if (t.mode === 'cctv') return `CCTV · ${t.vessel} ← ${t.barge} (${t.bookNumber})`;
  if (t.mode === 'foto') return `FOTO SURVEYOR · ${t.vessel} (${t.bookNumber})`;
  return `MENUNGGU PARTNER · ${t.vessel} (${t.bookNumber})`;
}

function dmTeardown() {
  DM_TIMERS.forEach(clearInterval);
  DM_TIMERS = [];
}

async function renderDischargeMonitoring(contentEl) {
  masterSetActiveNav('discharge-monitoring');
  dmTeardown();
  DM_STATE = null;
  contentEl.innerHTML = `
    <div class="page-head">
      <h1>Discharge Monitoring</h1>
      <div class="breadcrumb">Master <span class="current">/ Discharge Monitoring</span></div>
    </div>
    <div class="placeholder-box">Memuat…</div>
  `;
  try {
    const res = await apiFetch(DM_API);
    if (!res.ok) throw new Error(`API ${res.status}`);
    const rows = await res.json();
    DM_TARGETS = dmBuildTargets(rows);
    contentEl.innerHTML = dmPageShellHtml();
    dmPopulatePicker();
    if (DM_TARGETS.length) {
      dmSelectTarget(DM_TARGETS[0].id);
    } else {
      document.getElementById('dmDashboard').innerHTML =
        '<div class="placeholder-box">Tidak ada operasi muat yang tersedia untuk dipantau saat ini.</div>';
    }
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Discharge Monitoring</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function dmPageShellHtml() {
  return `
    <div class="page-head">
      <h1>Discharge Monitoring</h1>
      <div class="breadcrumb">Master <span class="current">/ Discharge Monitoring</span></div>
    </div>
    <div class="dm-picker-bar">
      <label for="dmTargetSelect">Monitoring</label>
      <select id="dmTargetSelect" onchange="dmSelectTarget(this.value)"></select>
    </div>
    <div id="dmDashboard"></div>
    <div id="dmReportPrint" class="dm-print-only"></div>
  `;
}

function dmPopulatePicker() {
  const sel = document.getElementById('dmTargetSelect');
  if (!sel) return;
  if (!DM_TARGETS.length) {
    sel.innerHTML = '<option value="">Tidak ada operasi muat</option>';
    return;
  }
  const byCustomer = {};
  DM_TARGETS.forEach(t => { (byCustomer[t.customerName] = byCustomer[t.customerName] || []).push(t); });
  sel.innerHTML = Object.keys(byCustomer).sort().map(name => `
    <optgroup label="${pcEscapeHtml(name)}">
      ${byCustomer[name].map(t => `<option value="${t.id}">${pcEscapeHtml(dmTargetOptionLabel(t))}</option>`).join('')}
    </optgroup>
  `).join('');
}

function dmSelectTarget(id) {
  const target = DM_TARGETS.find(t => t.id === id);
  if (!target) return;
  dmTeardown();
  DM_STATE = null;
  if (target.mode === 'foto') dmfRenderDashboard(target);
  else if (target.mode === 'pending') dmfRenderPending(target);
  else dmRenderDashboard(target);
  const sel = document.getElementById('dmTargetSelect');
  if (sel) sel.value = id;
}

function dmBuildState(target) {
  const hash = dmHash(target.id);
  const hours = 5 + (hash % 6);
  // The CCTV feed is simulated: `capacity` only scales the simulated discharge (rate and the
  // hopper fill) and is never shown as a target — there is no Cargo Plan to measure against.
  const capacity = 3000 + (hash % 4000);
  const hourlyRate = capacity / hours;
  const seedElapsedSec = 600 + (hash % 5400);
  const cumulative = Math.min(capacity, hourlyRate * (seedElapsedSec / 3600));
  return {
    target,
    capacity,
    hourlyRate,
    seedElapsedSec,
    cumulative,
    startedAt: Date.now(),
    flfUnit: `${target.craneType === 'Floating Crane' ? 'FC' : 'FLF'} Anchorage Unit-${1 + (hash % 3)}`,
    windBase: 6 + (hash % 8),
    log: [],
  };
}

function dmMetaChip(label, value) {
  return `<div class="dm-chip"><span class="dm-chip-label">${label}</span><span class="dm-chip-value">${pcEscapeHtml(value || '-')}</span></div>`;
}

function dmCamTileHtml(angle) {
  return `
    <div class="dm-cam-tile" id="dm-tile-${angle.key}" onclick="dmFocusTile('${angle.key}')">
      <canvas id="dm-canvas-${angle.key}" width="${DM_CANVAS_W}" height="${DM_CANVAS_H}"></canvas>
      <div class="dm-cam-overlay">
        <div class="dm-cam-overlay-top">
          <span class="dm-cam-rec"><span class="dm-cam-rec-dot"></span>REC</span>
          <span class="dm-cam-code">${angle.code}</span>
        </div>
        <div class="dm-cam-overlay-bottom">
          <span class="dm-cam-label">${angle.label}</span>
          <span class="dm-cam-time" id="dm-time-${angle.key}"></span>
        </div>
      </div>
      <button class="dm-snap-btn" title="Ambil snapshot" onclick="event.stopPropagation(); dmFlashSnapshot('${angle.key}')">📷</button>
    </div>
  `;
}

function dmRenderDashboard(target) {
  DM_STATE = dmBuildState(target);
  const dash = document.getElementById('dmDashboard');
  if (!dash) return;
  dash.innerHTML = `
    <div class="dm-console">
      <div class="dm-status-strip">
        <div class="dm-flf-name">${pcEscapeHtml(DM_STATE.flfUnit)}</div>
        <span class="status-pill dm-pill-live">● MONITORING</span>
        <div class="dm-status-right">
          <span>Elapsed <b id="dmElapsed">00:00:00</b></span>
          <span>Last sync <b id="dmLastSync">baru saja</b></span>
        </div>
      </div>
      <div class="dm-meta-row">
        ${dmMetaChip('Shipper', target.customerName)}
        ${dmMetaChip('Mother Vessel', target.vessel)}
        ${dmMetaChip('Barge', target.barge)}
        ${dmMetaChip('Tugboat', target.tug)}
        ${dmMetaChip('Booking No.', target.bookNumber)}
        ${dmMetaChip('Departure Jetty', target.dep)}
      </div>
      <div class="dm-cam-grid" id="dmCamGrid">
        ${DM_ANGLES.map(dmCamTileHtml).join('')}
      </div>
      <div class="dm-telemetry-row">
        <div class="dm-tele-card">
          <div class="dm-tele-label">Discharge Rate</div>
          <div class="dm-tele-value"><span id="dmRate">0</span> <small>t/h</small></div>
        </div>
        <div class="dm-tele-card dm-tele-wide">
          <div class="dm-tele-label">Cumulative Tonnage</div>
          <div class="dm-tele-value"><span id="dmCumulative">0</span> <small>MT</small></div>
        </div>
        <div class="dm-tele-card">
          <div class="dm-tele-label">Sea / Weather</div>
          <div class="dm-tele-value dm-weather" id="dmWeather">-</div>
        </div>
      </div>
      <div class="dm-log-panel">
        <div class="dm-log-head">Activity Log</div>
        <ul class="dm-log-list" id="dmLog"></ul>
      </div>
      <div class="dm-actions-row">
        <button class="btn btn-simpan" onclick="dmGenerateReport()">Generate Report</button>
      </div>
    </div>
  `;
  DM_ANGLES.forEach(a => dmStartCanvasLoop(a.key));
  dmSeedLog();
  dmUpdateTelemetryDom();

  const teleId = setInterval(() => {
    if (!document.getElementById('dmDashboard')) { clearInterval(teleId); return; }
    dmTickTelemetry();
  }, 2000);
  DM_TIMERS.push(teleId);

  const clockId = setInterval(() => {
    if (!document.getElementById('dmDashboard')) { clearInterval(clockId); return; }
    dmTickClockOnce();
  }, 1000);
  DM_TIMERS.push(clockId);
}

function dmFocusTile(key) {
  const grid = document.getElementById('dmCamGrid');
  if (!grid) return;
  const tile = document.getElementById(`dm-tile-${key}`);
  const already = tile.classList.contains('dm-focused');
  grid.querySelectorAll('.dm-cam-tile').forEach(t => t.classList.remove('dm-focused'));
  grid.classList.toggle('dm-cam-grid--focused', !already);
  if (!already) tile.classList.add('dm-focused');
}

function dmTickTelemetry() {
  const st = DM_STATE;
  if (!st) return;
  const inc = (st.hourlyRate / 3600) * 2 * (0.8 + Math.random() * 0.4);
  st.cumulative = Math.min(st.capacity * 1.02, st.cumulative + inc);
  dmUpdateTelemetryDom();
  if (Math.random() < 0.5) dmPushLog(DM_LOG_POOL[Math.floor(Math.random() * DM_LOG_POOL.length)]);
  const sync = document.getElementById('dmLastSync');
  if (sync) sync.textContent = 'baru saja';
}

function dmUpdateTelemetryDom() {
  const st = DM_STATE;
  if (!st) return;
  const rateEl = document.getElementById('dmRate');
  if (rateEl) rateEl.textContent = dmFormatTons(st.hourlyRate);
  const cumEl = document.getElementById('dmCumulative');
  if (cumEl) cumEl.textContent = dmFormatTons(st.cumulative);
  const wx = document.getElementById('dmWeather');
  if (wx) {
    const wind = (st.windBase + Math.sin(Date.now() / 9000) * 1.5).toFixed(1);
    wx.textContent = `Angin ${wind} kt · Sea State 2 · Jarak Pandang Baik`;
  }
}

function dmTickClockOnce() {
  const st = DM_STATE;
  if (!st) return;
  const elapsedSec = st.seedElapsedSec + (Date.now() - st.startedAt) / 1000;
  const el = document.getElementById('dmElapsed');
  if (el) el.textContent = dmFormatDuration(elapsedSec);
  DM_ANGLES.forEach(a => {
    const t = document.getElementById(`dm-time-${a.key}`);
    if (t) t.textContent = new Date().toLocaleTimeString();
  });
}

function dmSeedLog() {
  DM_STATE.log = [];
  dmPushLog('Monitoring session initialized — all 4 camera angles online.');
  dmPushLog(DM_LOG_POOL[0]);
}

function dmPushLog(message) {
  const st = DM_STATE;
  if (!st) return;
  st.log.unshift({ time: new Date().toLocaleTimeString(), message });
  st.log = st.log.slice(0, 8);
  const list = document.getElementById('dmLog');
  if (!list) return;
  list.innerHTML = st.log.map(e => `<li><span class="dm-log-time">${e.time}</span>${pcEscapeHtml(e.message)}</li>`).join('');
}

// --- Canvas rendering (mock camera feeds — no real video, drawn live per angle) ---

function dmStartCanvasLoop(angleKey) {
  const canvas = document.getElementById(`dm-canvas-${angleKey}`);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  function frame(t) {
    if (!canvas.isConnected) return;
    dmDrawAngle(ctx, angleKey, t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function dmDrawAngle(ctx, key, t) {
  ctx.clearRect(0, 0, DM_CANVAS_W, DM_CANVAS_H);
  if (key === 'barge') return dmDrawBargeHold(ctx, t);
  if (key === 'conveyor') return dmDrawConveyor(ctx, t);
  if (key === 'mothervessel') return dmDrawMotherVessel(ctx, t);
  if (key === 'weighbridge') return dmDrawWeighbridge(ctx, t);
}

function dmDrawBargeHold(ctx, t) {
  const w = DM_CANVAS_W, h = DM_CANVAS_H;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0e2233');
  grad.addColorStop(1, '#173247');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = h - 40 + i * 14 + Math.sin(x / 24 + t / 600 + i) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.fillStyle = '#2b3542';
  ctx.beginPath();
  ctx.moveTo(w * 0.15, h - 70);
  ctx.lineTo(w * 0.85, h - 70);
  ctx.lineTo(w * 0.78, h - 20);
  ctx.lineTo(w * 0.22, h - 20);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#111417';
  ctx.beginPath();
  ctx.moveTo(w * 0.28, h - 70);
  ctx.lineTo(w * 0.4, h - 110);
  ctx.lineTo(w * 0.5, h - 90);
  ctx.lineTo(w * 0.62, h - 118);
  ctx.lineTo(w * 0.72, h - 70);
  ctx.closePath();
  ctx.fill();

  const pivotX = w * 0.18, pivotY = h * 0.16;
  const angle = -0.35 + Math.sin(t / 1400) * 0.5;
  const armLen = h * 0.42;
  const armX = pivotX + Math.cos(angle) * armLen;
  const armY = pivotY + Math.sin(angle) * armLen;
  ctx.strokeStyle = '#d7b46a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(armX, armY);
  ctx.stroke();
  ctx.fillStyle = '#8a6d2f';
  ctx.fillRect(armX - 10, armY, 20, 16);
  ctx.beginPath();
  ctx.arc(pivotX, pivotY, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#d7b46a';
  ctx.fill();
}

function dmDrawConveyor(ctx, t) {
  const w = DM_CANVAS_W, h = DM_CANVAS_H;
  ctx.fillStyle = '#1c1f24';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#3a4048';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  const x1 = w * 0.05, y1 = h * 0.85, x2 = w * 0.9, y2 = h * 0.25;
  ctx.strokeStyle = '#565f6a';
  ctx.lineWidth = 26;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

  ctx.strokeStyle = '#2c3138';
  ctx.lineWidth = 26;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -(t / 20) % 24;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.setLineDash([]);

  const dx = x2 - x1, dy = y2 - y1;
  for (let i = 0; i < 5; i++) {
    const p = ((t / 900) + i / 5) % 1;
    const cx = x1 + dx * p, cy = y1 + dy * p;
    ctx.beginPath();
    ctx.arc(cx, cy - 8, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0d0f';
    ctx.fill();
  }
}

function dmDrawMotherVessel(ctx, t) {
  const w = DM_CANVAS_W, h = DM_CANVAS_H;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0a1626');
  grad.addColorStop(1, '#122036');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const hx = w * 0.12, hy = h * 0.15, hw = w * 0.76, hh = h * 0.7;
  ctx.strokeStyle = '#7d8ba0';
  ctx.lineWidth = 4;
  ctx.strokeRect(hx, hy, hw, hh);

  const st = DM_STATE;
  const ratio = st ? Math.min(1, st.cumulative / st.capacity) : 0.1;
  const fillH = hh * Math.max(0.04, ratio);
  const fillY = hy + hh - fillH;

  ctx.fillStyle = '#181410';
  ctx.beginPath();
  ctx.moveTo(hx, hy + hh);
  ctx.lineTo(hx, fillY);
  for (let x = 0; x <= hw; x += 10) {
    ctx.lineTo(hx + x, fillY + Math.sin(x / 20 + t / 500) * 3);
  }
  ctx.lineTo(hx + hw, hy + hh);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '13px monospace';
  ctx.fillText(`${Math.round(ratio * 100)}% FULL`, hx + 10, hy + 20);
}

function dmDrawWeighbridge(ctx, t) {
  const w = DM_CANVAS_W, h = DM_CANVAS_H;
  ctx.fillStyle = '#e7eaee';
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2, cy = h * 0.62, r = Math.min(w, h) * 0.32;
  ctx.strokeStyle = '#8f97a3';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();

  const st = DM_STATE;
  const rate = st ? st.hourlyRate : 0;
  const maxRate = st ? st.hourlyRate * 1.6 : 1;
  const ratio = Math.min(1, (rate * (0.9 + Math.sin(t / 700) * 0.08)) / maxRate);
  const startA = Math.PI * 1.1, endA = Math.PI * 1.9;
  const needleA = startA + (endA - startA) * ratio;

  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleA) * r * 0.85, cy + Math.sin(needleA) * r * 0.85);
  ctx.stroke();

  ctx.fillStyle = '#333';
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
}

// --- Snapshot & report (both ephemeral — nothing persisted server-side) ---

function dmCaptureFrame(canvas, angle) {
  const off = document.createElement('canvas');
  off.width = canvas.width;
  off.height = canvas.height;
  const ctx = off.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, off.height - 34, off.width, 34);
  ctx.fillStyle = '#fff';
  ctx.font = '14px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${angle.code}  ${angle.label}`, 10, off.height - 17);
  const ts = new Date().toLocaleString();
  const tsWidth = ctx.measureText(ts).width;
  ctx.fillText(ts, off.width - tsWidth - 10, off.height - 17);
  return off.toDataURL('image/png');
}

function dmFlashSnapshot(key) {
  const angle = DM_ANGLES.find(a => a.key === key);
  const canvas = document.getElementById(`dm-canvas-${key}`);
  if (!angle || !canvas) return;
  const dataUrl = dmCaptureFrame(canvas, angle);
  document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay" onclick="if(event.target===this) this.remove()">
      <div class="modal-card pc-modal-card" style="max-width:720px;">
        <div class="doc-preview-head">
          <h2>Snapshot — ${pcEscapeHtml(angle.label)}</h2>
          <button class="doc-preview-close" onclick="this.closest('.modal-overlay').remove()">&times;</button>
        </div>
        <div class="pc-modal-body" style="padding:16px;">
          <img src="${dataUrl}" style="width:100%;border-radius:6px;display:block;">
        </div>
      </div>
    </div>
  `);
}

function dmReportMetaRow(label, value) {
  return `<div><span>${label}</span><b>${pcEscapeHtml(value || '-')}</b></div>`;
}

function dmReportStat(label, value) {
  return `<div class="dm-report-stat"><span>${label}</span><b>${value}</b></div>`;
}

function dmGenerateReport() {
  const st = DM_STATE;
  if (!st) return;
  const target = st.target;
  const snapshots = DM_ANGLES.map(a => ({
    angle: a,
    dataUrl: dmCaptureFrame(document.getElementById(`dm-canvas-${a.key}`), a),
  }));
  const elapsedSec = st.seedElapsedSec + (Date.now() - st.startedAt) / 1000;

  const html = `
    <div class="dm-report">
      <div class="dm-report-header">
        <img src="${PDP_LOGO_IMG}" alt="PDP" class="dm-report-logo">
        <div>
          <h1>Coal Discharge Monitoring Report</h1>
          <div class="dm-report-sub">FLF CCTV Surveillance Summary — ${pcEscapeHtml(st.flfUnit)}</div>
        </div>
      </div>
      <div class="dm-report-meta">
        ${dmReportMetaRow('Shipper', target.customerName)}
        ${dmReportMetaRow('Booking Number', target.bookNumber)}
        ${dmReportMetaRow('Mother Vessel', target.vessel)}
        ${dmReportMetaRow('Barge / Tugboat', `${target.barge || '-'} / ${target.tug || '-'}`)}
        ${dmReportMetaRow('Departure Jetty', target.dep)}
        ${dmReportMetaRow('Report Generated', new Date().toLocaleString())}
      </div>
      <div class="dm-report-stats">
        ${dmReportStat('Cumulative Discharged', `${dmFormatTons(st.cumulative)} MT`)}
        ${dmReportStat('Discharge Rate', `${dmFormatTons(st.hourlyRate)} t/h`)}
        ${dmReportStat('Elapsed', dmFormatDuration(elapsedSec))}
      </div>
      <div class="dm-report-cams">
        ${snapshots.map(s => `
          <figure>
            <img src="${s.dataUrl}" alt="${pcEscapeHtml(s.angle.label)}">
            <figcaption>${s.angle.code} — ${pcEscapeHtml(s.angle.label)}</figcaption>
          </figure>
        `).join('')}
      </div>
      <div class="dm-report-log">
        <h3>Activity Log</h3>
        <table>
          <tbody>
            ${st.log.map(e => `<tr><td>${e.time}</td><td>${pcEscapeHtml(e.message)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="dm-report-sign">
        <div><div class="dm-sign-line"></div>Prepared by — Monitoring Operator</div>
        <div><div class="dm-sign-line"></div>Reviewed &amp; Approved by — Port Authority</div>
      </div>
      <div class="dm-report-footer">Generated automatically by PDP Discharge Monitoring System. For internal operational reporting.</div>
    </div>
  `;
  const el = pdpPrintArea('dmReportPrint');
  if (el) el.innerHTML = html;
  pdpSetPrintTitle('Laporan Discharge Monitoring', target.bookNumber, target.vessel, new Date().toISOString().slice(0, 10));
  window.print();
}
