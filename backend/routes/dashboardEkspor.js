const express = require('express');
const pool = require('../db/pool');
const { requireMaster } = require('../middleware/auth');

const router = express.Router();

router.use(requireMaster);

// Dashboard Ekspor reads peb_declarations — one row per PEB (Pemberitahuan Ekspor
// Barang) line. PDP has no live CEISA feed (ADR-0013), so the table is populated by
// backend/scripts/seed-dashboard-ekspor-demo.js; the shape mirrors what a CEISA
// import would produce so swapping the data source later leaves this route untouched.
async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS peb_declarations (
      id INT PRIMARY KEY AUTO_INCREMENT,
      peb_number VARCHAR(32) NOT NULL,
      tanggal_peb DATE NOT NULL,
      nama_eksportir VARCHAR(255) NOT NULL,
      jenis_izin VARCHAR(32) NOT NULL,
      kode_hs VARCHAR(16) NOT NULL,
      satuan VARCHAR(8) NOT NULL,
      jumlah DECIMAL(16,3) NOT NULL,
      jumlah_ton DECIMAL(16,3) NOT NULL,
      negara_tujuan VARCHAR(100) NOT NULL,
      nama_penerima VARCHAR(255) NOT NULL,
      kalori_arb VARCHAR(32) NOT NULL,
      nama_ppjk VARCHAR(255) NOT NULL,
      bea_keluar DECIMAL(18,2) NOT NULL DEFAULT 0,
      is_demo TINYINT(1) NOT NULL DEFAULT 0,
      UNIQUE KEY uniq_peb_number (peb_number),
      KEY idx_peb_tanggal (tanggal_peb),
      KEY idx_peb_eksportir (nama_eksportir),
      KEY idx_peb_hs (kode_hs)
    ) ENGINE=InnoDB
  `);
}
const ready = ensureTable().catch(err => console.error('peb_declarations ensureTable failed:', err));

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parseWindow(req, res) {
  // Date-only strings parse as local midnight so ymd() round-trips the same calendar day.
  const local = v => (v ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v) : null);
  const f = local(req.query.from);
  const t = local(req.query.to);
  if (!f || isNaN(f.getTime()) || !t || isNaN(t.getTime()) || f > t) {
    res.status(400).json({ error: 'from and to are required and from must not be after to' });
    return null;
  }
  return { from: f, to: t };
}

const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// Previous period of equal length ending the day before `from`.
function previousPeriod({ from, to }) {
  const days = Math.round((to - from) / 86400000) + 1;
  const prevTo = new Date(from); prevTo.setDate(prevTo.getDate() - 1);
  const prevFrom = new Date(prevTo); prevFrom.setDate(prevFrom.getDate() - (days - 1));
  return { from: prevFrom, to: prevTo };
}

function deltaPct(current, previous) {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

// Builds the WHERE clause shared by every aggregate. Filters are optional; multiple
// values per filter are comma-separated.
function buildWhere(period, filters) {
  const where = ['tanggal_peb BETWEEN ? AND ?'];
  const params = [ymd(period.from), ymd(period.to)];
  if (filters.eksportir.length) { where.push('nama_eksportir IN (?)'); params.push(filters.eksportir); }
  if (filters.kodeHs.length) { where.push('kode_hs IN (?)'); params.push(filters.kodeHs); }
  if (filters.izin.length) { where.push('jenis_izin IN (?)'); params.push(filters.izin); }
  return { sql: where.join(' AND '), params };
}

function parseFilters(q) {
  const list = v => (v ? String(v).split(',').map(s => s.trim()).filter(Boolean) : []);
  return { eksportir: list(q.eksportir), kodeHs: list(q.kodeHs), izin: list(q.izin) };
}

async function kpis(period, filters) {
  const w = buildWhere(period, filters);
  const [[r]] = await pool.query(
    `SELECT COUNT(*) AS peb, COUNT(DISTINCT nama_eksportir) AS eksportir,
            COALESCE(SUM(jumlah_ton), 0) AS barang, COALESCE(SUM(bea_keluar), 0) AS bea
     FROM peb_declarations WHERE ${w.sql}`, w.params);
  return { peb: Number(r.peb), eksportir: Number(r.eksportir), barang: Number(r.barang), bea: Number(r.bea) };
}

// Group by `keyCols`, sum `valueExpr`; returns Map(keyJoined -> {..cols, value}).
async function grouped(period, filters, cols, valueExpr) {
  const w = buildWhere(period, filters);
  const [rows] = await pool.query(
    `SELECT ${cols.join(', ')}, ${valueExpr} AS value FROM peb_declarations WHERE ${w.sql} GROUP BY ${cols.join(', ')}`, w.params);
  return rows.map(r => ({ ...r, value: Number(r.value) }));
}

// Current-period top-N with % Δ against the previous period's same key.
async function topWithDelta(period, prev, filters, cols, valueExpr, extraCols, limit) {
  const [cur, old] = await Promise.all([
    grouped(period, filters, [...cols, ...extraCols], valueExpr),
    grouped(prev, filters, [...cols, ...extraCols], valueExpr),
  ]);
  const key = r => [...cols, ...extraCols].map(c => r[c]).join('|');
  const oldMap = new Map(old.map(r => [key(r), r.value]));
  return cur.sort((a, b) => b.value - a.value).slice(0, limit).map(r => ({
    ...r, previous: oldMap.get(key(r)) ?? null, deltaPct: deltaPct(r.value, oldMap.get(key(r)) ?? 0),
  }));
}

// Monthly PEB count + tonase for every month touched by the window, each paired with
// the same month one year earlier (year-over-year context line on the charts).
async function monthlyTrend(period, filters) {
  const start = new Date(period.from.getFullYear() - 1, period.from.getMonth(), 1);
  const w = buildWhere({ from: start, to: period.to }, filters);
  const [rows] = await pool.query(
    `SELECT DATE_FORMAT(tanggal_peb, '%Y-%m') AS ym, COUNT(*) AS peb, COALESCE(SUM(jumlah_ton), 0) AS ton
     FROM peb_declarations WHERE ${w.sql} GROUP BY ym`, w.params);
  const map = new Map(rows.map(r => [r.ym, { peb: Number(r.peb), ton: Number(r.ton) }]));
  const out = [];
  const cursor = new Date(period.from.getFullYear(), period.from.getMonth(), 1);
  while (cursor <= period.to) {
    const ym = `${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}`;
    const pym = `${cursor.getFullYear() - 1}-${pad2(cursor.getMonth() + 1)}`;
    const c = map.get(ym), p = map.get(pym);
    out.push({
      label: `${MONTHS_ID[cursor.getMonth()]} ${cursor.getFullYear()}`,
      peb: c ? c.peb : 0, pebPrevYear: p ? p.peb : null,
      tonnage: c ? c.ton : 0, tonnagePrevYear: p ? p.ton : null,
    });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return out;
}

router.get('/', async (req, res) => {
  await ready;
  const period = parseWindow(req, res);
  if (!period) return;
  const prev = previousPeriod(period);
  const filters = parseFilters(req.query);

  try {
    const [
      curK, prevK, trend, topEksportir, topTujuan, topPenerima, topHs, kalori, ppjk, izinMix,
      [[latest]], [eksOpts], [hsOpts], [izinOpts],
    ] = await Promise.all([
      kpis(period, filters), kpis(prev, filters), monthlyTrend(period, filters),
      // Top Eksportir shows tonase (normalised ton) plus the exporter's permit type.
      topWithDelta(period, prev, filters, ['nama_eksportir', 'jenis_izin'], 'SUM(jumlah_ton)', [], 10),
      topWithDelta(period, prev, filters, ['negara_tujuan', 'satuan'], 'SUM(jumlah)', [], 10),
      topWithDelta(period, prev, filters, ['nama_penerima', 'satuan'], 'SUM(jumlah)', [], 8),
      topWithDelta(period, prev, filters, ['kode_hs', 'satuan'], 'SUM(jumlah)', [], 8),
      topWithDelta(period, prev, filters, ['kalori_arb', 'satuan'], 'SUM(jumlah)', [], 8),
      topWithDelta(period, prev, filters, ['nama_ppjk'], 'COUNT(*)', [], 6),
      grouped(period, filters, ['jenis_izin'], 'SUM(jumlah_ton)'),
      pool.query('SELECT MAX(tanggal_peb) AS latest FROM peb_declarations'),
      pool.query('SELECT DISTINCT nama_eksportir AS v FROM peb_declarations ORDER BY v'),
      pool.query('SELECT DISTINCT kode_hs AS v FROM peb_declarations ORDER BY v'),
      pool.query('SELECT DISTINCT jenis_izin AS v FROM peb_declarations ORDER BY v'),
    ]);

    res.json({
      period: { from: period.from, to: period.to },
      updatedAt: latest.latest,
      summary: {
        peb: { current: curK.peb, previous: prevK.peb, deltaPct: deltaPct(curK.peb, prevK.peb) },
        eksportir: { current: curK.eksportir, previous: prevK.eksportir, deltaPct: deltaPct(curK.eksportir, prevK.eksportir) },
        barang: { current: curK.barang, previous: prevK.barang, deltaPct: deltaPct(curK.barang, prevK.barang) },
        bea: { current: curK.bea, previous: prevK.bea, deltaPct: deltaPct(curK.bea, prevK.bea) },
      },
      monthlyTrend: trend,
      topEksportir, topTujuan, topPenerima, topHs, kalori, ppjk,
      izinMix: izinMix.sort((a, b) => b.value - a.value),
      filterOptions: {
        eksportir: eksOpts.map(r => r.v), kodeHs: hsOpts.map(r => r.v), izin: izinOpts.map(r => r.v),
      },
    });
  } catch (err) {
    console.error('dashboard-ekspor failed:', err);
    res.status(500).json({ error: 'failed to load dashboard' });
  }
});

module.exports = router;
