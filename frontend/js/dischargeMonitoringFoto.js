// Discharge Monitoring — Foto Surveyor mode (see CONTEXT.md "Mode Pemantauan").
// Gear vessels loading without an FLF / Floating Crane have no rig, hence no CCTV:
// supervision relies on two surveyor photos per day (Pagi / Sore) from rotating
// angles. Surveyor upload isn't built yet, so every photo, timestamp and gap here is
// seeded client-side mock data — deterministic per Booking Order so reloads match.

const DMF_W = 1024;
const DMF_H = 768;
const DMF_DAY_MS = 86400000;
const DMF_WITA_MS = 8 * 3600000;
const DMF_SLOT_GRACE_MS = 3600000;

const DMF_ANGLES = [
  { key: 'haluan', label: 'Haluan', desc: 'Bow — sisi depan kapal', heading: 58 },
  { key: 'buritan', label: 'Buritan', desc: 'Stern — anjungan & cerobong', heading: 236 },
  { key: 'kiri', label: 'Lambung Kiri', desc: 'Port side — tampak penuh', heading: 142 },
  { key: 'kanan', label: 'Lambung Kanan', desc: 'Starboard — tongkang sandar', heading: 322 },
  { key: 'palka', label: 'Palka', desc: 'Cargo hold — muatan batubara', heading: 190 },
  { key: 'draft', label: 'Draft Mark', desc: 'Tanda sarat air lambung', heading: 97 },
];

const DMF_SLOTS = [
  { key: 'pagi', label: 'Pagi', hour: 8, code: 'P' },
  { key: 'sore', label: 'Sore', hour: 16, code: 'S' },
];

let DMF_STATE = null;
const DMF_PHOTO_CACHE = new Map();
let DMF_GRAIN = null;

// --- Seeded randomness & WITA date helpers ---

function dmfRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dmfPad(n) {
  return String(n).padStart(2, '0');
}

function dmfWitaMidnight(ts) {
  return Math.floor((ts + DMF_WITA_MS) / DMF_DAY_MS) * DMF_DAY_MS - DMF_WITA_MS;
}

function dmfParseEta(str) {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(str || '');
  if (!m) return null;
  return Date.UTC(+m[3], +m[2] - 1, +m[1]) - DMF_WITA_MS;
}

function dmfClock(ts) {
  const d = new Date(ts + DMF_WITA_MS);
  return `${dmfPad(d.getUTCHours())}:${dmfPad(d.getUTCMinutes())}`;
}

function dmfYmd(ts) {
  const d = new Date(ts + DMF_WITA_MS);
  return `${d.getUTCFullYear()}${dmfPad(d.getUTCMonth() + 1)}${dmfPad(d.getUTCDate())}`;
}

function dmfFmtDate(ts, opts) {
  return new Date(ts).toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar', ...opts });
}

function dmfFmtDms(deg, pos, neg) {
  const tenths = Math.round(Math.abs(deg) * 36000);
  const d = Math.floor(tenths / 36000);
  const m = Math.floor((tenths % 36000) / 600);
  const s = ((tenths % 600) / 10).toFixed(1);
  return `${d}°${dmfPad(m)}'${s.padStart(4, '0')}"${deg < 0 ? neg : pos}`;
}

// --- State: loading days, slots, photos ---

function dmfBuildState(target) {
  const hash = dmHash(target.id);
  const now = Date.now();
  const today = dmfWitaMidnight(now);
  const plannedDays = 3 + (hash % 5);

  let start;
  if (target.mulaiMuatAt) {
    start = dmfWitaMidnight(new Date(target.mulaiMuatAt).getTime());
  } else {
    const eta = dmfParseEta(target.eta);
    const seeded = today - (2 + (hash % 4)) * DMF_DAY_MS;
    start = (eta !== null && eta <= today && eta >= today - 14 * DMF_DAY_MS) ? eta : seeded;
  }
  const end = target.selesaiMuatAt
    ? dmfWitaMidnight(new Date(target.selesaiMuatAt).getTime())
    : start + (plannedDays - 1) * DMF_DAY_MS;
  const finished = target.selesaiMuatAt ? true : end < today;
  const lastDay = finished ? end : today;
  const dayCount = Math.min(31, Math.max(1, Math.round((lastDay - start) / DMF_DAY_MS) + 1));
  const totalDays = finished ? dayCount : Math.max(dayCount, plannedDays);

  // The vessel swings at one anchorage position; the surveyor's boat drifts a little per shot.
  const posRng = dmfRng(hash ^ 0x5bd1e995);
  const baseLat = -(0.29 + posRng() * 0.05);
  const baseLon = 117.57 + posRng() * 0.07;

  const days = [];
  for (let i = 0; i < dayCount; i++) {
    const dayTs = start + i * DMF_DAY_MS;
    const pagiAngle = (hash + i) % DMF_ANGLES.length;
    const soreAngle = (pagiAngle + 2 + ((hash + i) % 3)) % DMF_ANGLES.length;
    const slots = DMF_SLOTS.map((slot, si) => {
      const r = dmfRng(hash ^ (i * 7919 + si * 104729 + 17));
      const due = dayTs + slot.hour * 3600000;
      const deadline = due + DMF_SLOT_GRACE_MS;
      const takenAt = due + (-20 + Math.floor(r() * 62)) * 60000;
      const uploadedAt = takenAt + (3 + Math.floor(r() * 12)) * 60000;
      const missed = dayTs < today && r() < 0.1;
      let status;
      if (!missed && uploadedAt <= now) status = 'ok';
      else if (now < deadline) status = 'belum';
      else status = 'terlambat';
      return {
        id: `FS-${target.bookNumber}-${dmfYmd(dayTs)}-${slot.code}`,
        slot,
        angle: DMF_ANGLES[si === 0 ? pagiAngle : soreAngle],
        dayIndex: i,
        dayTs,
        due,
        deadline,
        takenAt,
        uploadedAt,
        status,
        load: Math.min(1, (i + (si === 0 ? 0.3 : 0.75)) / totalDays),
        lat: baseLat + (r() - 0.5) * 0.0012,
        lon: baseLon + (r() - 0.5) * 0.0012,
        accuracy: 3 + Math.floor(r() * 6),
        headingJitter: Math.floor((r() - 0.5) * 24),
      };
    });
    days.push({ index: i, dayTs, isToday: dayTs === today, slots });
  }

  const allSlots = days.flatMap(d => d.slots);
  const dueSlots = allSlots.filter(s => s.status !== 'belum');
  return {
    target,
    finished,
    start,
    lastDay,
    days,
    photos: allSlots.filter(s => s.status === 'ok'),
    dueCount: dueSlots.length,
    okCount: dueSlots.filter(s => s.status === 'ok').length,
    lateCount: dueSlots.filter(s => s.status === 'terlambat').length,
    look: dmfShipLook(target.vessel),
  };
}

function dmfShipLook(vessel) {
  const h = dmHash(vessel || 'vessel');
  const hulls = ['#1c2631', '#222222', '#5a1d1d', '#1e3a2d', '#22385a'];
  const cranes = ['#e0ad22', '#e8e6de', '#d7812b'];
  const bands = ['#1f5fa8', '#b83227', '#e0ad22', '#2e8b57'];
  const decks = ['#7d3a2c', '#4f6656', '#6a7075'];
  return {
    hull: hulls[h % hulls.length],
    crane: cranes[(h >>> 3) % cranes.length],
    band: bands[(h >>> 5) % bands.length],
    deck: decks[(h >>> 7) % decks.length],
    name: String(vessel || '').replace(/^M\.?\s*V\.?\s*/i, '').toUpperCase(),
  };
}

// --- Canvas colour helpers ---

function dmfHexRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function dmfShade(hex, amt) {
  const [r, g, b] = dmfHexRgb(hex).map(c => Math.max(0, Math.min(255, c + amt)));
  return `rgb(${r},${g},${b})`;
}

function dmfRgba(hex, a) {
  const [r, g, b] = dmfHexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// --- Scene building blocks ---

function dmfSky(ctx, w, hy, slot, rng) {
  const g = ctx.createLinearGradient(0, 0, 0, hy);
  if (slot === 'pagi') {
    g.addColorStop(0, '#5b92c8');
    g.addColorStop(0.6, '#a1c3de');
    g.addColorStop(1, '#e2e9e8');
  } else {
    g.addColorStop(0, '#5783b5');
    g.addColorStop(0.55, '#aab8c4');
    g.addColorStop(1, '#efd0a4');
  }
  ctx.fillStyle = g;
  ctx.fillRect(-40, -40, w + 80, hy + 42);

  const sx = slot === 'pagi' ? w * 0.16 : w * 0.84;
  const sy = slot === 'pagi' ? hy * 0.2 : hy * 0.6;
  const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, w * 0.5);
  sun.addColorStop(0, 'rgba(255,248,226,0.65)');
  sun.addColorStop(0.25, 'rgba(255,244,220,0.22)');
  sun.addColorStop(1, 'rgba(255,244,220,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(-40, -40, w + 80, hy + 42);

  const tint = slot === 'pagi' ? '255,255,255' : '255,238,220';
  const count = 4 + Math.floor(rng() * 5);
  for (let c = 0; c < count; c++) {
    const cy = hy * (0.08 + rng() * 0.72);
    const scale = 0.35 + (1 - cy / hy) * 0.9;
    const cx = rng() * w;
    const size = w * (0.05 + rng() * 0.08) * scale;
    const puffs = 7 + Math.floor(rng() * 6);
    for (let p = 0; p < puffs; p++) {
      const px = cx + (rng() - 0.5) * size * 2.6;
      const py = cy + (rng() - 0.6) * size * 0.4;
      const r = size * (0.3 + rng() * 0.5);
      const pg = ctx.createRadialGradient(px, py, 0, px, py, r);
      pg.addColorStop(0, `rgba(${tint},0.5)`);
      pg.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function dmfCoast(ctx, w, hy, rng) {
  [['rgba(120,138,136,0.45)', 12, 0.35], ['rgba(82,102,96,0.6)', 7, 0.6]].forEach(([color, amp, span]) => {
    const from = rng() * w * 0.3;
    const to = Math.min(w + 40, from + w * (span + rng() * 0.5));
    const p1 = rng() * 6, p2 = rng() * 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(from, hy + 1);
    for (let x = from; x <= to; x += 6) {
      const edge = Math.min(1, (x - from) / 60, (to - x) / 60);
      const y = hy - edge * (amp * 0.4 + amp * 0.6 * (0.5 + 0.5 * Math.sin(x / 47 + p1) * Math.sin(x / 13 + p2)));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(to, hy + 1);
    ctx.closePath();
    ctx.fill();
  });
  // Distant ships at anchor
  const n = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const x = rng() * w, s = 18 + rng() * 26;
    ctx.fillStyle = 'rgba(70,80,86,0.55)';
    ctx.fillRect(x, hy - s * 0.12, s, s * 0.12);
    ctx.fillRect(x + s * 0.78, hy - s * 0.3, s * 0.14, s * 0.2);
  }
}

function dmfSea(ctx, w, h, hy, slot, rng) {
  const g = ctx.createLinearGradient(0, hy, 0, h);
  g.addColorStop(0, slot === 'pagi' ? '#8ea6aa' : '#b3a68f');
  g.addColorStop(0.18, '#56798a');
  g.addColorStop(1, '#1f3d4b');
  ctx.fillStyle = g;
  ctx.fillRect(-40, hy, w + 80, h - hy + 40);

  ctx.lineCap = 'round';
  for (let k = 0; k < 1300; k++) {
    const depth = Math.pow(rng(), 1.5);
    const y = hy + depth * (h - hy + 20);
    const x = rng() * (w + 60) - 30;
    const len = 3 + depth * 55 * (0.4 + rng());
    ctx.lineWidth = 0.6 + depth * 2.4;
    ctx.strokeStyle = rng() < 0.5
      ? `rgba(215,232,238,${0.05 + depth * 0.13})`
      : `rgba(8,28,38,${0.08 + depth * 0.16})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rng() - 0.5) * depth * 2);
    ctx.stroke();
  }
  // Sun glitter on the water
  const gx = slot === 'pagi' ? w * 0.16 : w * 0.84;
  for (let k = 0; k < 260; k++) {
    const depth = Math.pow(rng(), 1.3);
    const y = hy + 4 + depth * (h - hy) * 0.7;
    const x = gx + (rng() - 0.5) * (40 + depth * 320);
    ctx.fillStyle = `rgba(255,246,222,${(0.35 + rng() * 0.4) * (1 - depth * 0.6)})`;
    ctx.fillRect(x, y, 2 + depth * 10 * rng(), 1 + depth * 1.5);
  }
}

function dmfReflection(ctx, x1, x2, waterY, depth, color, rng) {
  const phase = rng() * 6;
  for (let y = 0; y < depth; y += 3) {
    const off = Math.sin(y * 0.33 + phase) * (2 + y * 0.05);
    ctx.fillStyle = dmfRgba(color, 0.42 * (1 - y / depth));
    ctx.fillRect(x1 + off, waterY + 2 + y, x2 - x1, 2);
  }
}

function dmfRustStreaks(ctx, x1, x2, y1, height, count, rng) {
  for (let i = 0; i < count; i++) {
    const x = x1 + rng() * (x2 - x1);
    const y = y1 + rng() * height * 0.3;
    const len = height * (0.2 + rng() * 0.6);
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(150,78,38,${0.18 + rng() * 0.25})`);
    g.addColorStop(1, 'rgba(150,78,38,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1 + rng() * 2.5, len);
  }
}

// Side-view bulk carrier with deck cranes, drawn bow-left in local coordinates;
// `mirror` flips it bow-right. Returns crane jib tips in screen coordinates.
function dmfDrawShip(ctx, o) {
  const { x0, waterY, L, look, load, mirror, w, rng } = o;
  const F = L * (0.088 - 0.03 * load);
  const deckY = waterY - F;
  const boot = L * (0.003 + 0.01 * (1 - load));
  const bowX = x0, sternX = x0 + L;
  const toScreen = (x, y) => ({ x: mirror ? w - x : x, y });
  const tips = [];

  ctx.save();
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }

  dmfReflection(ctx, bowX + L * 0.04, sternX - L * 0.01, waterY, F * 1.2, look.hull, rng);

  // Hull
  ctx.beginPath();
  ctx.moveTo(bowX, deckY - L * 0.014);
  ctx.lineTo(bowX + L * 0.085, deckY - L * 0.014);
  ctx.lineTo(bowX + L * 0.09, deckY);
  ctx.lineTo(sternX - L * 0.17, deckY);
  ctx.lineTo(sternX - L * 0.165, deckY - L * 0.008);
  ctx.lineTo(sternX, deckY - L * 0.008);
  ctx.lineTo(sternX - L * 0.012, waterY + 1);
  ctx.lineTo(bowX + L * 0.04, waterY + 1);
  ctx.quadraticCurveTo(bowX + L * 0.012, waterY - F * 0.3, bowX, deckY - L * 0.014);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, deckY - L * 0.014, 0, waterY);
  hg.addColorStop(0, dmfShade(look.hull, 30));
  hg.addColorStop(0.15, dmfShade(look.hull, 10));
  hg.addColorStop(1, dmfShade(look.hull, -10));
  ctx.fillStyle = hg;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const bg = ctx.createLinearGradient(0, waterY - boot, 0, waterY);
  bg.addColorStop(0, '#9a3026');
  bg.addColorStop(1, '#6e1f19');
  ctx.fillStyle = bg;
  ctx.fillRect(bowX, waterY - boot, L, boot + 2);
  ctx.fillStyle = 'rgba(70,85,48,0.35)';
  ctx.fillRect(bowX, waterY - boot - 2, L, 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.13)';
  ctx.lineWidth = 1;
  for (let x = bowX + L * 0.05; x < sternX; x += L * 0.022) {
    ctx.beginPath(); ctx.moveTo(x, deckY - L * 0.02); ctx.lineTo(x, waterY); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(bowX, deckY + F * 0.45); ctx.lineTo(sternX, deckY + F * 0.45); ctx.stroke();
  dmfRustStreaks(ctx, bowX + L * 0.05, sternX - L * 0.03, deckY, F, 26, rng);
  // Plimsoll-style draft ticks at the bow
  ctx.fillStyle = 'rgba(240,240,232,0.8)';
  for (let k = 0; k < 7; k++) {
    const y = waterY - boot - F * 0.07 - k * F * 0.11;
    if (y < deckY + F * 0.1) break;
    ctx.fillRect(bowX + L * 0.043, y, L * 0.005, Math.max(1.5, F * 0.035));
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(1, L * 0.0012);
  ctx.beginPath(); ctx.moveTo(bowX + L * 0.09, deckY + 2); ctx.lineTo(sternX - L * 0.17, deckY + 2); ctx.stroke();

  // Hawse pipe & anchor
  ctx.fillStyle = '#121416';
  ctx.beginPath();
  ctx.ellipse(bowX + L * 0.03, deckY + F * 0.16, L * 0.006, L * 0.0038, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2d2f31';
  ctx.fillRect(bowX + L * 0.028, deckY + F * 0.18, L * 0.004, F * 0.2);
  ctx.beginPath();
  ctx.arc(bowX + L * 0.03, deckY + F * 0.38, L * 0.007, 0, Math.PI);
  ctx.fill();

  // Railing along the main deck
  ctx.strokeStyle = 'rgba(232,232,226,0.55)';
  ctx.lineWidth = Math.max(1, L * 0.0011);
  const railY = deckY - F * 0.12;
  ctx.beginPath(); ctx.moveTo(bowX + L * 0.09, railY); ctx.lineTo(sternX - L * 0.17, railY); ctx.stroke();
  for (let x = bowX + L * 0.09; x < sternX - L * 0.17; x += L * 0.012) {
    ctx.beginPath(); ctx.moveTo(x, railY); ctx.lineTo(x, deckY); ctx.stroke();
  }

  // Foremast
  ctx.strokeStyle = '#d9d9d2';
  ctx.lineWidth = Math.max(1.5, L * 0.0025);
  ctx.beginPath(); ctx.moveTo(bowX + L * 0.05, deckY - L * 0.014); ctx.lineTo(bowX + L * 0.05, deckY - F * 1.1); ctx.stroke();

  // Hatch coamings
  for (let i = 0; i < 5; i++) {
    const hx = bowX + L * (0.14 + i * 0.128), hw = L * 0.095, hh = F * 0.22;
    const cg = ctx.createLinearGradient(0, deckY - hh, 0, deckY);
    cg.addColorStop(0, dmfShade(look.deck, 30));
    cg.addColorStop(1, dmfShade(look.deck, -15));
    ctx.fillStyle = cg;
    ctx.fillRect(hx, deckY - hh, hw, hh);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(hx, deckY - hh, hw, Math.max(1, hh * 0.1));
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (let r = 1; r < 6; r++) ctx.fillRect(hx + (hw * r) / 6, deckY - hh, 1, hh);
  }

  // Deck cranes (the vessel's own gear)
  const jibs = o.jibs || [];
  for (let i = 0; i < 4; i++) {
    const cx = bowX + L * (0.14 + i * 0.128 + 0.095 + 0.0165);
    const pw = L * 0.011, ph = F * 0.6;
    ctx.fillStyle = dmfShade(look.crane, -20);
    ctx.fillRect(cx - pw / 2, deckY - ph, pw, ph);
    const houseY = deckY - ph - F * 0.3;
    const hgc = ctx.createLinearGradient(cx - L * 0.014, 0, cx + L * 0.014, 0);
    hgc.addColorStop(0, dmfShade(look.crane, 15));
    hgc.addColorStop(1, dmfShade(look.crane, -30));
    ctx.fillStyle = hgc;
    ctx.fillRect(cx - L * 0.014, houseY, L * 0.028, F * 0.3);
    ctx.fillStyle = '#26323b';
    ctx.fillRect(cx - L * 0.011, houseY + F * 0.06, L * 0.008, F * 0.08);

    const jib = jibs[i] || { elev: 0.16 + rng() * 0.1, reach: 1, dir: -1 };
    const px = cx, py = houseY + F * 0.2;
    const len = L * 0.2 * jib.reach;
    const tx = px + Math.cos(jib.elev) * len * jib.dir;
    const ty = py - Math.sin(jib.elev) * L * 0.2;
    const nx = -(ty - py), ny = tx - px;
    const nl = Math.hypot(nx, ny) || 1;
    const bw = L * 0.0055, tw = L * 0.002;
    ctx.fillStyle = look.crane;
    ctx.beginPath();
    ctx.moveTo(px + (nx / nl) * bw, py + (ny / nl) * bw);
    ctx.lineTo(tx + (nx / nl) * tw, ty + (ny / nl) * tw);
    ctx.lineTo(tx - (nx / nl) * tw, ty - (ny / nl) * tw);
    ctx.lineTo(px - (nx / nl) * bw, py - (ny / nl) * bw);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(30,30,30,0.7)';
    ctx.beginPath(); ctx.moveTo(px, houseY); ctx.lineTo(tx, ty); ctx.stroke();
    if (!jib.working) {
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty + F * 0.25); ctx.stroke();
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(tx - 2, ty + F * 0.25, 4, F * 0.06);
    }
    tips.push(toScreen(tx, ty));
  }

  // Accommodation block, bridge, lifeboat, funnel
  const sx0 = sternX - L * 0.155, sw = L * 0.1;
  const baseY = deckY - L * 0.008;
  const tierH = F * 0.36;
  for (let t = 0; t < 5; t++) {
    let x = sx0 + t * L * 0.004;
    let width = sw - t * L * 0.004;
    if (t === 4) { x -= L * 0.022; width += L * 0.026; }
    const y = baseY - (t + 1) * tierH;
    const sg = ctx.createLinearGradient(x, 0, x + width, 0);
    sg.addColorStop(0, '#f5f5f1');
    sg.addColorStop(1, '#c9cecd');
    ctx.fillStyle = sg;
    ctx.fillRect(x, y, width, tierH);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, y + tierH - 1.5, width, 1.5);
    const winW = t === 4 ? L * 0.009 : L * 0.005;
    const winH = tierH * (t === 4 ? 0.42 : 0.3);
    ctx.fillStyle = t === 4 ? '#1d2c36' : '#33434e';
    for (let wx = x + L * 0.006; wx + winW < x + width - L * 0.004; wx += winW + L * (t === 4 ? 0.002 : 0.007)) {
      ctx.fillRect(wx, y + tierH * 0.3, winW, winH);
    }
  }
  ctx.fillStyle = '#ef7a1b';
  ctx.beginPath();
  ctx.ellipse(sx0 + sw * 0.55, baseY - tierH * 1.7, L * 0.018, tierH * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(sx0 + sw * 0.55 - L * 0.014, baseY - tierH * 1.84, L * 0.028, tierH * 0.06);
  const fx = sternX - L * 0.052, fTop = baseY - tierH * 6.4;
  ctx.fillStyle = '#e9e9e3';
  ctx.beginPath();
  ctx.moveTo(fx - L * 0.014, baseY - tierH * 5);
  ctx.lineTo(fx - L * 0.01, fTop);
  ctx.lineTo(fx + L * 0.016, fTop);
  ctx.lineTo(fx + L * 0.014, baseY - tierH * 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = look.band;
  ctx.fillRect(fx - L * 0.0115, fTop + tierH * 0.45, L * 0.0265, tierH * 0.35);
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(fx - L * 0.01, fTop, L * 0.026, tierH * 0.18);
  ctx.strokeStyle = '#d4d4cc';
  ctx.lineWidth = Math.max(1.2, L * 0.0016);
  const mastX = sx0 + sw * 0.35;
  ctx.beginPath();
  ctx.moveTo(mastX, baseY - tierH * 5); ctx.lineTo(mastX, baseY - tierH * 6.3);
  ctx.moveTo(mastX - L * 0.008, baseY - tierH * 5.9); ctx.lineTo(mastX + L * 0.008, baseY - tierH * 5.9);
  ctx.stroke();

  ctx.restore();

  // Hull name — drawn unmirrored so it always reads left-to-right
  const namePos = toScreen(bowX + L * 0.1, deckY + F * 0.44);
  ctx.save();
  ctx.font = `bold ${Math.max(10, F * 0.22)}px "Arial Black", Arial, sans-serif`;
  ctx.textAlign = mirror ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(238,238,232,0.88)';
  ctx.fillText(look.name, namePos.x, namePos.y);
  ctx.restore();

  return { deckY, F, tips };
}

function dmfCoalTexture(ctx, x1, y1, x2, y2, count, sizeAt, rng) {
  for (let i = 0; i < count; i++) {
    const x = x1 + rng() * (x2 - x1);
    const y = y1 + rng() * (y2 - y1);
    const s = sizeAt(y) * (0.5 + rng());
    const l = 8 + Math.floor(rng() * 40);
    ctx.fillStyle = `rgb(${l},${l - 2},${l - 4})`;
    ctx.beginPath();
    const n = 4 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rng() * 0.5;
      const r = s * (0.6 + rng() * 0.5);
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.75;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (rng() < 0.35) {
      ctx.fillStyle = `rgba(210,215,220,${0.15 + rng() * 0.3})`;
      ctx.fillRect(x - s * 0.3, y - s * 0.35, Math.max(1, s * 0.35), Math.max(1, s * 0.18));
    }
  }
}

function dmfDrawBarge(ctx, o) {
  const { x, waterY, len, load, rng } = o;
  const fb = len * (0.05 - 0.025 * load);
  const top = waterY - fb;

  dmfReflection(ctx, x + len * 0.03, x + len * 0.97, waterY, fb * 2.4, '#4a2f1f', rng);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + len, top);
  ctx.lineTo(x + len * 0.965, waterY + 1);
  ctx.lineTo(x + len * 0.035, waterY + 1);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, top, 0, waterY);
  g.addColorStop(0, '#7a5036');
  g.addColorStop(1, '#3a2517');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  dmfRustStreaks(ctx, x, x + len, top, fb, 30, rng);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  for (let sx = x + len * 0.04; sx < x + len; sx += len * 0.06) ctx.fillRect(sx, top, 1, fb);
  ctx.restore();
  ctx.fillStyle = '#2b1c12';
  ctx.fillRect(x, top - len * 0.006, len, len * 0.007);

  // Coal cargo heaped on deck
  const peak = len * (0.03 + 0.07 * Math.max(0.25, load));
  const p1 = rng() * 6, p2 = rng() * 6;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + len * 0.04, top - len * 0.004);
  for (let t = 0; t <= 1.0001; t += 0.01) {
    const env = Math.pow(Math.sin(Math.PI * t), 0.55);
    const bump = 1 + 0.12 * Math.sin(t * 19 + p1) + 0.06 * Math.sin(t * 47 + p2);
    ctx.lineTo(x + len * (0.04 + t * 0.92), top - len * 0.004 - peak * env * bump);
  }
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, top - peak, 0, top);
  cg.addColorStop(0, '#46423c');
  cg.addColorStop(1, '#141312');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.clip();
  dmfCoalTexture(ctx, x, top - peak * 1.2, x + len, top, 380, () => len * 0.0045, rng);
  ctx.restore();

  if (o.tug) {
    const tl = len * 0.2;
    const tx = x - tl * 0.95;
    const tTop = waterY - tl * 0.1;
    dmfReflection(ctx, tx, tx + tl, waterY, tl * 0.18, '#1d2f4a', rng);
    ctx.fillStyle = '#1d2f4a';
    ctx.beginPath();
    ctx.moveTo(tx, tTop - tl * 0.03);
    ctx.lineTo(tx + tl, tTop + tl * 0.02);
    ctx.lineTo(tx + tl * 0.95, waterY + 1);
    ctx.lineTo(tx + tl * 0.12, waterY + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8f2a22';
    ctx.fillRect(tx + tl * 0.1, waterY - tl * 0.02, tl * 0.86, tl * 0.02 + 1);
    ctx.fillStyle = '#f1f1ec';
    ctx.fillRect(tx + tl * 0.35, tTop - tl * 0.3, tl * 0.34, tl * 0.28);
    ctx.fillRect(tx + tl * 0.4, tTop - tl * 0.45, tl * 0.24, tl * 0.16);
    ctx.fillStyle = '#23323d';
    ctx.fillRect(tx + tl * 0.42, tTop - tl * 0.41, tl * 0.2, tl * 0.06);
    ctx.fillRect(tx + tl * 0.38, tTop - tl * 0.22, tl * 0.28, tl * 0.05);
    ctx.strokeStyle = '#d6d6cf';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(tx + tl * 0.52, tTop - tl * 0.45); ctx.lineTo(tx + tl * 0.52, tTop - tl * 0.7); ctx.stroke();
    ctx.fillStyle = '#111';
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(tx + tl * (0.2 + k * 0.16), tTop + tl * 0.04, tl * 0.025, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { top, peak };
}

function dmfDrawGrab(ctx, x, y, s, fromX, fromY, falling, rng) {
  ctx.strokeStyle = 'rgba(25,25,25,0.85)';
  ctx.lineWidth = Math.max(1, s * 0.03);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY); ctx.lineTo(x - s * 0.08, y - s * 0.45);
  ctx.moveTo(fromX, fromY); ctx.lineTo(x + s * 0.08, y - s * 0.45);
  ctx.stroke();
  ctx.fillStyle = '#d4892a';
  ctx.fillRect(x - s * 0.18, y - s * 0.5, s * 0.36, s * 0.14);
  ctx.fillStyle = '#3b3a36';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.45, y - s * 0.34);
  ctx.lineTo(x + s * 0.45, y - s * 0.34);
  ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.2, x, y + s * 0.28);
  ctx.quadraticCurveTo(x - s * 0.5, y + s * 0.2, x - s * 0.45, y - s * 0.34);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.34); ctx.lineTo(x, y + s * 0.26); ctx.stroke();
  if (falling) {
    for (let i = 0; i < 70; i++) {
      const px = x + (rng() - 0.5) * s * 0.6;
      const py = y + s * 0.3 + rng() * s * 1.4;
      const l = 15 + Math.floor(rng() * 40);
      ctx.fillStyle = `rgba(${l},${l},${l},${0.5 + rng() * 0.5})`;
      ctx.fillRect(px, py, 1 + rng() * s * 0.05, 1 + rng() * s * 0.05);
    }
    ctx.fillStyle = 'rgba(90,85,78,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y + s * 1.4, s * 0.8, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- Scenes per angle ---

function dmfSceneSide(ctx, w, h, p, look, rng, kind) {
  const hy = h * (0.33 + rng() * 0.05);
  dmfSky(ctx, w, hy, p.slot.key, rng);
  dmfCoast(ctx, w, hy, rng);
  dmfSea(ctx, w, h, hy, p.slot.key, rng);

  if (kind === 'haluan') {
    const L = w * 2.3;
    const x0 = w * (0.1 + rng() * 0.08);
    const waterY = hy + h * 0.33;
    const ship = dmfDrawShip(ctx, { x0, waterY, L, look, load: p.load, mirror: false, w, rng });
    ctx.strokeStyle = 'rgba(28,28,28,0.9)';
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(x0 + L * 0.03, ship.deckY + ship.F * 0.18);
    ctx.lineTo(x0 - w * 0.06, waterY + 4);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (kind === 'buritan') {
    const L = w * 2.1;
    dmfDrawShip(ctx, { x0: w * 0.93 - L, waterY: hy + h * 0.34, L, look, load: p.load, mirror: false, w, rng });
  } else if (kind === 'kiri') {
    const L = w * 0.9;
    const waterY = hy + h * 0.13;
    dmfDrawShip(ctx, {
      x0: w * 0.05, waterY, L, look, load: p.load, mirror: false, w, rng,
      jibs: [null, { elev: 0.95, reach: 0.4, dir: 1, working: true }, null, null],
    });
    dmfDrawBarge(ctx, { x: w * (0.3 + rng() * 0.08), waterY: waterY + h * 0.2, len: w * 0.5, load: 0.4 + rng() * 0.5, rng, tug: true });
  } else {
    const L = w * 1.3;
    const waterY = hy + h * 0.2;
    const ship = dmfDrawShip(ctx, {
      x0: w * 0.04, waterY, L, look, load: p.load, mirror: true, w, rng,
      jibs: [null, { elev: 0.7, reach: 0.55, dir: -1, working: true }, null, null],
    });
    const barge = dmfDrawBarge(ctx, { x: w * 0.2, waterY: waterY + h * 0.2, len: w * 0.64, load: 0.5 + rng() * 0.4, rng, tug: true });
    const tip = ship.tips[1];
    const gs = w * 0.05;
    dmfDrawGrab(ctx, tip.x, barge.top - barge.peak * 0.8, gs, tip.x, tip.y, false, rng);
  }
  return hy;
}

function dmfScenePalka(ctx, w, h, p, look, rng) {
  // Looking down into an open hold from the hatch coaming.
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.1);
  sky.addColorStop(0, p.slot.key === 'pagi' ? '#8db8dc' : '#9fb0c2');
  sky.addColorStop(1, p.slot.key === 'pagi' ? '#d9e5ea' : '#ecd2ae');
  ctx.fillStyle = sky;
  ctx.fillRect(-40, -40, w + 80, h * 0.1 + 40);
  ctx.fillStyle = dmfShade(look.deck, -5);
  ctx.fillRect(-40, h * 0.09, w + 80, h);

  // Far-side crane pedestal and folded hatch covers
  ctx.fillStyle = dmfShade(look.crane, -15);
  ctx.fillRect(w * 0.7, -10, w * 0.05, h * 0.16);
  ctx.fillStyle = look.crane;
  ctx.fillRect(w * 0.66, -10, w * 0.13, h * 0.05);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = dmfShade(look.deck, 20 - i * 8);
    ctx.fillRect(w * (0.24 + i * 0.012), h * (0.05 + i * 0.012), w * 0.52, h * 0.05);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    for (let r = 0; r < 12; r++) ctx.fillRect(w * (0.26 + r * 0.04), h * (0.05 + i * 0.012), 2, h * 0.05);
  }

  const O = [[w * 0.17, h * 0.15], [w * 0.83, h * 0.15], [w * 1.08, h * 1.02], [-w * 0.08, h * 1.02]];
  const I = [[w * 0.215, h * 0.19], [w * 0.785, h * 0.19], [w * 0.98, h * 0.95], [w * 0.02, h * 0.95]];
  const vp = [w * 0.5, h * 0.42];
  const k = 0.12 + 0.5 * (1 - p.load);
  const Fl = I.map(([x, y]) => [x + (vp[0] - x) * k, y + (vp[1] - y) * k]);
  const poly = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };

  // Coaming ring
  poly(O);
  const og = ctx.createLinearGradient(0, h * 0.15, 0, h);
  og.addColorStop(0, dmfShade(look.deck, 25));
  og.addColorStop(1, dmfShade(look.deck, -10));
  ctx.fillStyle = og;
  ctx.fill();

  // Hold walls
  const walls = [
    { pts: [I[0], I[1], Fl[1], Fl[0]], c1: '#5d6468', c2: '#3a3f42' },
    { pts: [I[0], Fl[0], Fl[3], I[3]], c1: '#2f3437', c2: '#1f2325' },
    { pts: [I[1], I[2], Fl[2], Fl[1]], c1: '#6b7276', c2: '#474d50' },
  ];
  walls.forEach(wl => {
    poly(wl.pts);
    const g = ctx.createLinearGradient(wl.pts[0][0], wl.pts[0][1], wl.pts[2][0], wl.pts[2][1]);
    g.addColorStop(0, wl.c1);
    g.addColorStop(1, wl.c2);
    ctx.fillStyle = g;
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  for (let t = 0.08; t < 1; t += 0.09) {
    [[0, 3], [1, 2]].forEach(([a, b]) => {
      const sx = I[a][0] + (I[b][0] - I[a][0]) * t, sy = I[a][1] + (I[b][1] - I[a][1]) * t;
      const ex = Fl[a][0] + (Fl[b][0] - Fl[a][0]) * t, ey = Fl[a][1] + (Fl[b][1] - Fl[a][1]) * t;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    });
  }
  ctx.save();
  poly([I[0], I[1], Fl[1], Fl[0]]);
  ctx.clip();
  dmfRustStreaks(ctx, I[0][0], I[1][0], I[0][1], Fl[0][1] - I[0][1], 30, rng);
  ctx.restore();

  // Coal surface, then a heap under the grab
  const heapX = w * (0.4 + rng() * 0.2);
  const heapH = h * (0.08 + 0.1 * p.load);
  const baseY = (Fl[0][1] + Fl[3][1]) / 2 + 30;
  ctx.save();
  poly(Fl);
  ctx.moveTo(Fl[0][0] + 20, baseY);
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const x = Fl[0][0] + 20 + t * (Fl[1][0] - Fl[0][0] - 40);
    const d = (x - heapX) / (w * 0.22);
    ctx.lineTo(x, baseY - heapH * Math.exp(-d * d) * (1 + 0.1 * Math.sin(t * 25)));
  }
  ctx.lineTo(Fl[1][0] - 20, baseY);
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, Fl[0][1] - heapH, 0, Fl[3][1]);
  cg.addColorStop(0, '#141312');
  cg.addColorStop(1, '#23211e');
  ctx.fillStyle = cg;
  ctx.fill('nonzero');
  ctx.clip('nonzero');
  dmfCoalTexture(ctx, Fl[3][0], Fl[0][1] - heapH, Fl[2][0], Fl[3][1] + 10, 5200,
    y => 1.5 + ((y - Fl[0][1]) / (Fl[3][1] - Fl[0][1] + 1)) * 6, rng);
  ctx.restore();

  // Sun shadow across part of the hold
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  const sd = p.slot.key === 'pagi' ? 1 : -1;
  const edgeX = sd > 0 ? I[0][0] : I[1][0];
  ctx.moveTo(edgeX, I[0][1]);
  ctx.lineTo(edgeX + sd * w * 0.3, I[0][1]);
  ctx.lineTo(edgeX + sd * w * 0.12, h);
  ctx.lineTo(edgeX - sd * w * 0.3, h);
  ctx.closePath();
  ctx.fill();

  // Grab discharging into the hold
  const gs = w * 0.1;
  dmfDrawGrab(ctx, heapX, h * 0.4, gs, heapX + w * 0.04, -20, true, rng);

  // Coaming top edge highlight & coal dust haze
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 3;
  poly(I);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,112,100,0.035)';
  ctx.fillRect(0, 0, w, h);
}

function dmfSceneDraft(ctx, w, h, p, look, rng) {
  const draft = 5.4 + p.load * 6.2 + (rng() - 0.5) * 0.06;
  const ppm = h * 0.34;
  const waterY = h * (0.6 + rng() * 0.05);
  const yOf = m => waterY - (m - draft) * ppm;
  const breakM = 9.6;

  const hullTop = look.hull === '#5a1d1d' ? '#1f2225' : look.hull;
  const topG = ctx.createLinearGradient(0, 0, w, 0);
  topG.addColorStop(0, dmfShade(hullTop, 22));
  topG.addColorStop(0.6, dmfShade(hullTop, 4));
  topG.addColorStop(1, dmfShade(hullTop, -8));
  ctx.fillStyle = topG;
  ctx.fillRect(-40, -40, w + 80, waterY + 40);
  const redTop = Math.max(-40, yOf(breakM));
  if (redTop < waterY) {
    const rg = ctx.createLinearGradient(0, 0, w, 0);
    rg.addColorStop(0, '#a3352a');
    rg.addColorStop(1, '#7a231c');
    ctx.fillStyle = rg;
    ctx.fillRect(-40, redTop, w + 80, waterY - redTop);
  }

  // Plating seams, weathering, algae band
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  [0.18, 0.72].forEach(f => { ctx.beginPath(); ctx.moveTo(w * f, -40); ctx.lineTo(w * f + 6, waterY); ctx.stroke(); });
  [yOf(Math.floor(draft) + 1.35), yOf(Math.floor(draft) + 2.7)].forEach(y => {
    ctx.beginPath(); ctx.moveTo(-40, y); ctx.lineTo(w + 40, y); ctx.stroke();
  });
  dmfRustStreaks(ctx, 0, w, -20, waterY, 60, rng);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(${rng() < 0.5 ? '200,200,190' : '40,20,15'},${0.05 + rng() * 0.12})`;
    ctx.fillRect(rng() * w, rng() * waterY, 1 + rng() * 5, 1 + rng() * 3);
  }
  const al = ctx.createLinearGradient(0, waterY - h * 0.05, 0, waterY);
  al.addColorStop(0, 'rgba(70,92,52,0)');
  al.addColorStop(1, 'rgba(70,92,52,0.55)');
  ctx.fillStyle = al;
  ctx.fillRect(-40, waterY - h * 0.05, w + 80, h * 0.05);

  // Metric draft marks: "nM" at whole metres, 2/4/6/8 at each 20 cm, numeral base = draft.
  const colX = w * (0.38 + rng() * 0.08);
  const numH = 0.1 * ppm;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `bold ${numH * 1.32}px "Arial Narrow", Arial, sans-serif`;
  for (let m = Math.floor(draft - 1); m <= Math.ceil(draft + 3); m++) {
    for (let dcm = 0; dcm < 10; dcm += 2) {
      const val = m + dcm / 10;
      const y = yOf(val);
      if (y > waterY + 2 || y < -numH) continue;
      const text = dcm === 0 ? `${m}M` : String(dcm);
      ctx.fillStyle = 'rgba(244,244,236,0.94)';
      ctx.fillText(text, colX + (dcm === 0 ? -numH * 0.9 : 0), y);
      for (let s = 0; s < 6; s++) {
        ctx.fillStyle = dmfRgba(hullTop, 0.6);
        ctx.fillRect(colX + rng() * numH * 1.5 - (dcm === 0 ? numH * 0.9 : 0), y - rng() * numH, 1 + rng() * 3, 1 + rng() * 2);
      }
    }
  }

  // Water with hull reflection and waterline foam
  const wg = ctx.createLinearGradient(0, waterY, 0, h);
  wg.addColorStop(0, '#34525a');
  wg.addColorStop(1, '#1a3036');
  ctx.fillStyle = wg;
  ctx.fillRect(-40, waterY, w + 80, h - waterY + 40);
  for (let y = 0; y < h - waterY + 20; y += 3) {
    const off = Math.sin(y * 0.4 + rng() * 2) * (3 + y * 0.04);
    ctx.fillStyle = `rgba(20,14,12,${0.4 * (1 - y / (h - waterY + 20))})`;
    ctx.fillRect(-40 + off, waterY + y, w + 80, 2);
    if (y < 90 && y % 6 === 0) {
      ctx.fillStyle = `rgba(235,235,225,${0.18 * (1 - y / 90)})`;
      ctx.fillRect(colX + off * 2, waterY + y, numH * 1.4, 2);
    }
  }
  ctx.lineCap = 'round';
  for (let k = 0; k < 700; k++) {
    const d = rng();
    const y = waterY + 3 + d * (h - waterY);
    ctx.strokeStyle = rng() < 0.5 ? `rgba(210,230,232,${0.08 + d * 0.15})` : `rgba(5,20,25,${0.1 + d * 0.15})`;
    ctx.lineWidth = 1 + d * 2.5;
    const x = rng() * w;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6 + d * 50, y); ctx.stroke();
  }
  for (let i = 0; i < 380; i++) {
    ctx.fillStyle = `rgba(245,245,238,${0.3 + rng() * 0.5})`;
    ctx.fillRect(rng() * w, waterY - 2 + Math.pow(rng(), 2) * 12, 1 + rng() * 4, 1 + rng() * 2);
  }
}

// --- Photo post-processing & geotag stamp ---

function dmfGrainPattern(ctx) {
  if (!DMF_GRAIN) {
    DMF_GRAIN = document.createElement('canvas');
    DMF_GRAIN.width = DMF_GRAIN.height = 160;
    const g = DMF_GRAIN.getContext('2d');
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 40;
    }
    g.putImageData(img, 0, 0);
  }
  return ctx.createPattern(DMF_GRAIN, 'repeat');
}

function dmfPostProcess(ctx, w, h, slot) {
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = slot === 'pagi' ? 'rgba(190,215,255,0.35)' : 'rgba(255,170,95,0.45)';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = dmfGrainPattern(ctx);
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.9);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function dmfCompass(deg) {
  const dirs = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function dmfStamp(ctx, w, h, p, target) {
  const pad = 22;
  const location = target.loadingPoint || 'Muara Berau Anchorage';
  const heading = (p.angle.heading + p.headingJitter + 360) % 360;
  const lines = [
    `${location}, Kalimantan Timur`,
    `${dmfFmtDms(p.lat, 'N', 'S')}  ${dmfFmtDms(p.lon, 'E', 'W')}  ·  ±${p.accuracy} m`,
    `${target.vessel}  ·  ${p.angle.label}  ·  Slot ${p.slot.label}`,
    `Surveyor: ${target.surveyor || '-'}${target.surveyorPic ? ` (${target.surveyorPic})` : ''}`,
  ];
  ctx.save();
  ctx.font = 'bold 58px Arial, sans-serif';
  const timeText = dmfClock(p.takenAt);
  const timeW = ctx.measureText(timeText).width;
  ctx.font = '19px Arial, sans-serif';
  const bodyW = Math.max(...lines.map(l => ctx.measureText(l).width));
  const boxW = Math.min(w - pad * 2, Math.max(timeW + 220, bodyW) + 36);
  const boxH = 74 + lines.length * 26 + 34;
  const bx = pad, by = h - pad - boxH;
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 10);
  ctx.fill();

  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 3;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillText(timeText, bx + 18, by + 62);
  ctx.fillStyle = '#f5c518';
  ctx.fillRect(bx + 30 + timeW, by + 16, 4, 50);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText(dmfFmtDate(p.takenAt, { day: '2-digit', month: '2-digit', year: 'numeric' }), bx + 46 + timeW, by + 36);
  ctx.font = '19px Arial, sans-serif';
  ctx.fillText(`${dmfFmtDate(p.takenAt, { weekday: 'long' })} · WITA`, bx + 46 + timeW, by + 62);
  ctx.font = '19px Arial, sans-serif';
  lines.forEach((l, i) => ctx.fillText(l, bx + 18, by + 100 + i * 26));
  ctx.font = '15px "Courier New", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`ID ${p.id}`, bx + 18, by + boxH - 14);

  ctx.textAlign = 'right';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`${heading}° ${dmfCompass(heading)}`, w - pad, pad + 18);
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('PDP · FOTO SURVEYOR', w - pad, pad + 38);
  ctx.restore();
}

function dmfRenderPhoto(p, state) {
  const canvas = document.createElement('canvas');
  canvas.width = DMF_W;
  canvas.height = DMF_H;
  const ctx = canvas.getContext('2d');
  const rng = dmfRng(dmHash(p.id));
  const tilt = (rng() - 0.5) * 0.03;
  ctx.save();
  ctx.translate(DMF_W / 2, DMF_H / 2);
  ctx.rotate(tilt);
  ctx.scale(1.04, 1.04);
  ctx.translate(-DMF_W / 2, -DMF_H / 2);
  const key = p.angle.key;
  if (key === 'palka') dmfScenePalka(ctx, DMF_W, DMF_H, p, state.look, rng);
  else if (key === 'draft') dmfSceneDraft(ctx, DMF_W, DMF_H, p, state.look, rng);
  else dmfSceneSide(ctx, DMF_W, DMF_H, p, state.look, rng, key);
  ctx.restore();
  dmfPostProcess(ctx, DMF_W, DMF_H, p.slot.key);
  dmfStamp(ctx, DMF_W, DMF_H, p, state.target);
  return canvas.toDataURL('image/jpeg', 0.86);
}

function dmfPhotoUrl(p) {
  if (!DMF_PHOTO_CACHE.has(p.id)) DMF_PHOTO_CACHE.set(p.id, dmfRenderPhoto(p, DMF_STATE));
  return DMF_PHOTO_CACHE.get(p.id);
}

// --- Dashboard ---

function dmfSlotTileHtml(p) {
  const hh = dmfPad(p.slot.hour);
  const deadline = dmfPad(p.slot.hour + 1);
  if (p.status === 'ok') {
    return `
      <div class="dmf-photo" id="dmf-tile-${p.id}" onclick="dmfOpenLightbox('${p.id}')">
        <img id="dmf-img-${p.id}" alt="${pcEscapeHtml(`${p.slot.label} — ${p.angle.label}`)}">
        <div class="dmf-photo-meta">
          <span class="dmf-slot-tag">${p.slot.label.toUpperCase()}</span>
          <span>${pcEscapeHtml(p.angle.label)}</span>
        </div>
      </div>`;
  }
  if (p.status === 'belum') {
    return `
      <div class="dmf-photo dmf-photo--empty">
        <div class="dmf-empty-inner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
          <b>Belum diunggah</b>
          <span>Slot ${p.slot.label} ${hh}:00 WITA · batas ${deadline}:00</span>
        </div>
      </div>`;
  }
  return `
    <div class="dmf-photo dmf-photo--empty dmf-photo--late">
      <div class="dmf-empty-inner">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>
        <b>Terlambat</b>
        <span>Tidak ada foto slot ${p.slot.label} (batas ${deadline}:00 WITA)</span>
      </div>
    </div>`;
}

function dmfDayRowHtml(day) {
  return `
    <div class="dmf-day">
      <div class="dmf-day-label">
        <b>Hari ke-${day.index + 1}</b>
        <span>${dmfFmtDate(day.dayTs, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</span>
        ${day.isToday ? '<em>Hari ini</em>' : ''}
      </div>
      <div class="dmf-slots">${day.slots.map(dmfSlotTileHtml).join('')}</div>
    </div>`;
}

function dmfRenderDashboard(target) {
  DMF_STATE = dmfBuildState(target);
  const st = DMF_STATE;
  const dash = document.getElementById('dmDashboard');
  if (!dash) return;
  const pct = st.dueCount ? (st.okCount / st.dueCount) * 100 : 100;
  dash.innerHTML = `
    <div class="dm-console dmf-console">
      <div class="dm-status-strip">
        <div class="dm-flf-name">${pcEscapeHtml(target.vessel)}</div>
        <span class="status-pill dmf-pill-foto">● FOTO SURVEYOR</span>
        <span class="status-pill ${st.finished ? 'dmf-pill-done' : 'dm-pill-live'}">${st.finished ? 'Selesai Muat' : 'Sedang Muat'}</span>
        <div class="dm-status-right">
          <span>Hari muat <b>ke-${st.days.length}</b></span>
          <span>Slot <b>Pagi 08:00 · Sore 16:00 WITA</b></span>
        </div>
      </div>
      <div class="dmf-notice">
        Kapal <b>Gear</b> tanpa FLF / Floating Crane — tidak ada CCTV terpasang. Pengawasan menggunakan foto surveyor 2× sehari dari sudut kapal yang berbeda.
      </div>
      <div class="dm-meta-row">
        ${dmMetaChip('Shipper', target.customerName)}
        ${dmMetaChip('Mother Vessel', target.vessel)}
        ${dmMetaChip('Vessel Type', target.vesselType)}
        ${dmMetaChip('Booking No.', target.bookNumber)}
        ${dmMetaChip('Surveyor', target.surveyor)}
        ${dmMetaChip('Surveyor PIC', target.surveyorPic)}
        ${dmMetaChip('Loading Point', target.loadingPoint)}
      </div>
      <div class="dm-telemetry-row">
        <div class="dm-tele-card">
          <div class="dm-tele-label">Kelengkapan Foto</div>
          <div class="dm-tele-value">${st.okCount}<small> / ${st.dueCount} slot</small></div>
          <div class="dm-progress" style="margin-top:8px;"><div class="dm-progress-bar" style="width:${pct.toFixed(1)}%"></div></div>
        </div>
        <div class="dm-tele-card${st.lateCount ? ' dmf-tele-late' : ''}">
          <div class="dm-tele-label">Terlambat</div>
          <div class="dm-tele-value">${st.lateCount}<small> slot</small></div>
          <div class="dm-tele-sub">${st.lateCount ? 'Lewat batas tanpa foto' : 'Semua slot tepat waktu'}</div>
        </div>
        <div class="dm-tele-card">
          <div class="dm-tele-label">Cargo Aktual</div>
          <div class="dm-tele-value">${dmFormatTons(target.aktual)} <small>MT</small></div>
          <div class="dm-tele-sub">${target.loadedTrips ? `${target.loadedTrips} / ${target.bargeCount} trip dimuat` : 'Belum dimuat'}</div>
        </div>
      </div>
      <div class="dm-log-panel dmf-timeline">
        <div class="dm-log-head">Dokumentasi Harian</div>
        ${st.days.slice().reverse().map(dmfDayRowHtml).join('')}
      </div>
      <div class="dm-actions-row">
        <button class="btn btn-simpan" onclick="dmfGenerateReport()">Generate Laporan</button>
      </div>
    </div>
  `;
  dmfFillThumbs(st);
}

// Photos are drawn one per tick so a long operation doesn't freeze the page.
function dmfFillThumbs(st) {
  const queue = st.photos.slice().reverse();
  function next() {
    if (DMF_STATE !== st || !queue.length) return;
    const p = queue.shift();
    const img = document.getElementById(`dmf-img-${p.id}`);
    if (!img) return;
    img.src = dmfPhotoUrl(p);
    img.closest('.dmf-photo').classList.add('dmf-loaded');
    setTimeout(next, 0);
  }
  setTimeout(next, 0);
}

function dmfRenderPending(target) {
  DMF_STATE = null;
  const dash = document.getElementById('dmDashboard');
  if (!dash) return;
  dash.innerHTML = `
    <div class="dm-console dmf-console">
      <div class="dm-status-strip">
        <div class="dm-flf-name">${pcEscapeHtml(target.vessel)}</div>
        <span class="status-pill dmf-pill-pending">● MENUNGGU PARTNER</span>
      </div>
      <div class="dmf-notice dmf-notice--warn">
        Kapal <b>Gearless</b> memerlukan Floating Loading Facility atau Floating Crane untuk memuat. Crane Type belum ditetapkan pada Partner Assignment Booking Order ini, sehingga mode pemantauan (CCTV / Foto Surveyor) belum dapat ditentukan.
      </div>
      <div class="dm-meta-row">
        ${dmMetaChip('Shipper', target.customerName)}
        ${dmMetaChip('Mother Vessel', target.vessel)}
        ${dmMetaChip('Vessel Type', target.vesselType)}
        ${dmMetaChip('Booking No.', target.bookNumber)}
        ${dmMetaChip('Surveyor', target.surveyor)}
      </div>
    </div>
  `;
}

// --- Lightbox ---

function dmfOpenLightbox(id) {
  const st = DMF_STATE;
  if (!st) return;
  const idx = st.photos.findIndex(p => p.id === id);
  if (idx < 0) return;
  dmfCloseLightbox();
  document.body.insertAdjacentHTML('beforeend', '<div class="dmf-lightbox" id="dmfLightbox" onclick="if(event.target===this) dmfCloseLightbox()"></div>');
  document.addEventListener('keydown', dmfLightboxKey);
  dmfShowLightbox(idx);
}

function dmfCloseLightbox() {
  const el = document.getElementById('dmfLightbox');
  if (el) el.remove();
  document.removeEventListener('keydown', dmfLightboxKey);
}

function dmfLightboxKey(e) {
  const el = document.getElementById('dmfLightbox');
  if (!el) return;
  const idx = Number(el.dataset.idx);
  if (e.key === 'Escape') dmfCloseLightbox();
  else if (e.key === 'ArrowLeft') dmfShowLightbox(idx - 1);
  else if (e.key === 'ArrowRight') dmfShowLightbox(idx + 1);
}

function dmfLbRow(label, value) {
  return `<div class="dmf-lb-row"><span>${label}</span><b>${pcEscapeHtml(value || '-')}</b></div>`;
}

function dmfShowLightbox(idx) {
  const st = DMF_STATE;
  const el = document.getElementById('dmfLightbox');
  if (!st || !el || idx < 0 || idx >= st.photos.length) return;
  const p = st.photos[idx];
  const t = st.target;
  el.dataset.idx = idx;
  el.innerHTML = `
    <div class="dmf-lb-card">
      <button class="dmf-lb-close" onclick="dmfCloseLightbox()" title="Tutup">&times;</button>
      <div class="dmf-lb-media">
        <img src="${dmfPhotoUrl(p)}" alt="${pcEscapeHtml(p.angle.label)}">
        <button class="dmf-lb-nav dmf-lb-prev" ${idx === 0 ? 'disabled' : ''} onclick="dmfShowLightbox(${idx - 1})" title="Sebelumnya">&#8249;</button>
        <button class="dmf-lb-nav dmf-lb-next" ${idx === st.photos.length - 1 ? 'disabled' : ''} onclick="dmfShowLightbox(${idx + 1})" title="Berikutnya">&#8250;</button>
      </div>
      <div class="dmf-lb-side">
        <div class="dmf-lb-title">${pcEscapeHtml(p.angle.label)} <span class="dmf-slot-tag">${p.slot.label.toUpperCase()}</span></div>
        <div class="dmf-lb-sub">${pcEscapeHtml(p.angle.desc)}</div>
        ${dmfLbRow('ID Foto', p.id)}
        ${dmfLbRow('Hari Muat', `Hari ke-${p.dayIndex + 1}`)}
        ${dmfLbRow('Tanggal', dmfFmtDate(p.takenAt, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}
        ${dmfLbRow('Waktu Ambil', `${dmfClock(p.takenAt)} WITA`)}
        ${dmfLbRow('Waktu Unggah', `${dmfClock(p.uploadedAt)} WITA`)}
        ${dmfLbRow('Koordinat', `${dmfFmtDms(p.lat, 'N', 'S')} ${dmfFmtDms(p.lon, 'E', 'W')}`)}
        ${dmfLbRow('Akurasi GPS', `±${p.accuracy} m`)}
        ${dmfLbRow('Mother Vessel', t.vessel)}
        ${dmfLbRow('Surveyor', t.surveyor)}
        ${dmfLbRow('PIC', t.surveyorPic)}
        <div class="dmf-lb-count">${idx + 1} / ${st.photos.length}</div>
      </div>
    </div>
  `;
}

// --- Printable report ---

function dmfGenerateReport() {
  const st = DMF_STATE;
  if (!st) return;
  const t = st.target;
  const pct = st.dueCount ? (st.okCount / st.dueCount) * 100 : 100;
  const period = `${dmfFmtDate(st.start, { day: 'numeric', month: 'short', year: 'numeric' })} – ${dmfFmtDate(st.lastDay, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const slotFigure = p => {
    const caption = `${p.slot.label} — ${pcEscapeHtml(p.angle.label)}`;
    if (p.status === 'ok') {
      return `<figure><img src="${dmfPhotoUrl(p)}" alt="${caption}"><figcaption>${caption} · ${dmfClock(p.takenAt)} WITA · ${p.id}</figcaption></figure>`;
    }
    const label = p.status === 'belum' ? 'BELUM DIUNGGAH' : 'TERLAMBAT — TIDAK ADA FOTO';
    return `<figure><div class="dmf-report-missing">${label}</div><figcaption>${caption} · slot ${dmfPad(p.slot.hour)}:00 WITA</figcaption></figure>`;
  };

  const html = `
    <div class="dm-report">
      <div class="dm-report-header">
        <img src="${PDP_LOGO_IMG}" alt="PDP" class="dm-report-logo">
        <div>
          <h1>Laporan Dokumentasi Surveyor</h1>
          <div class="dm-report-sub">Pengawasan Pemuatan Kapal Gear Tanpa FLF / Floating Crane — Foto Surveyor 2× Sehari</div>
        </div>
      </div>
      <div class="dm-report-meta">
        ${dmReportMetaRow('Shipper', t.customerName)}
        ${dmReportMetaRow('Booking Number', t.bookNumber)}
        ${dmReportMetaRow('Mother Vessel', t.vessel)}
        ${dmReportMetaRow('Vessel Type', t.vesselType)}
        ${dmReportMetaRow('Surveyor', t.surveyor)}
        ${dmReportMetaRow('Surveyor PIC', t.surveyorPic)}
        ${dmReportMetaRow('Loading Point', t.loadingPoint)}
        ${dmReportMetaRow('Periode Muat', period)}
        ${dmReportMetaRow('Status Muat', st.finished ? 'Selesai Muat' : 'Sedang Muat')}
        ${dmReportMetaRow('Laporan Dibuat', new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) + ' WITA')}
      </div>
      <div class="dm-report-stats">
        ${dmReportStat('Kelengkapan Foto', `${st.okCount}/${st.dueCount} (${pct.toFixed(0)}%)`)}
        ${dmReportStat('Slot Terlambat', st.lateCount)}
        ${dmReportStat('Hari Muat', st.days.length)}
        ${dmReportStat('Cargo Aktual', `${dmFormatTons(t.aktual)} MT`)}
      </div>
      ${st.days.map(d => `
        <div class="dmf-report-day">
          <h3>Hari ke-${d.index + 1} — ${dmfFmtDate(d.dayTs, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
          <div class="dm-report-cams">${d.slots.map(slotFigure).join('')}</div>
        </div>
      `).join('')}
    </div>
  `;
  const el = pdpPrintArea('dmReportPrint');
  if (el) el.innerHTML = html;
  pdpSetPrintTitle('Laporan Dokumentasi Surveyor', t.bookNumber, t.vessel, period);
  window.print();
}
