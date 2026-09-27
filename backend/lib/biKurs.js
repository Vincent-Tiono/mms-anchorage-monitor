const { XMLParser } = require('fast-xml-parser');

const BI_BASE = 'https://www.bi.go.id/biwebservice/wskursbi.asmx';
const xmlParser = new XMLParser({ ignoreAttributes: true, trimValues: true });

function toArray(val) {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// BI dates show up as either compact 'YYYYMMDD' or 'M/D/YYYY' depending on endpoint —
// normalize both (and already-ISO strings) to 'YYYY-MM-DD'.
function toIsoDate(v) {
  const s = String(v).trim();
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return s;
}

/**
 * @param {{ endpoint: string, source: string, parseRow: (fields: Record<string,string>) => any }} config
 */
async function fetchBiKurs(config, mts, startDate, endDate, retries = 3, retryDelayMs = 300) {
  const url = `${BI_BASE}/${config.endpoint}?mts=${encodeURIComponent(mts)}&startdate=${startDate}&enddate=${endDate}`;

  for (let attempt = 1; attempt <= retries; attempt++) {
    let xml;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let res;
      try {
        res = await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
      if (!res.ok) throw new Error(`upstream ${res.status}`);
      xml = await res.text();
    } catch {
      if (attempt === retries) return null;
      await sleep(retryDelayMs * 2 ** (attempt - 1));
      continue;
    }

    let parsed;
    try {
      parsed = xmlParser.parse(xml);
    } catch {
      return null; // deterministic parse failure — retrying the same bytes won't help
    }

    // BI wraps rows as DataSet > diffgr:diffgram > NewDataSet > Table (not bare NewDataSet
    // at root) — diffgram is empty/absent entirely when the query matches zero rows.
    const tables = toArray(parsed?.DataSet?.['diffgr:diffgram']?.NewDataSet?.Table);
    return tables.map(config.parseRow).filter(r => r !== null && r !== undefined);
  }
  return null;
}

const CACHE_TTL_MS = 900 * 1000;
const cache = new Map();

async function fetchBiKursCached(config, mts, startDate, endDate, retries = 3, retryDelayMs = 300, ttlMs = CACHE_TTL_MS) {
  const key = `${config.source}|${mts}|${startDate}|${endDate}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.rows;

  const rows = await fetchBiKurs(config, mts, startDate, endDate, retries, retryDelayMs);
  if (rows !== null) cache.set(key, { at: Date.now(), rows });
  return rows;
}

/* ---------------- storage ---------------- */

async function ensureBiKursTable(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bi_kurs_rates (
      source  ENUM('jisdor', 'tengah') NOT NULL,
      mts     VARCHAR(10) NOT NULL,
      tanggal DATE NOT NULL,
      jual    DECIMAL(15,4) NULL,
      beli    DECIMAL(15,4) NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (source, mts, tanggal)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

let readyPromise = null;

// Both jisdor.js and kursTengah.js call this at load time — memoized so the
// CREATE TABLE only actually runs once regardless of route load order.
function ensureBiKursTableReady(pool) {
  if (!readyPromise) readyPromise = ensureBiKursTable(pool);
  return readyPromise;
}

async function persistRows(pool, source, rows) {
  if (!rows.length) return;
  const values = rows.map(r => [source, r.mts, r.tanggal, r.jual ?? null, r.beli]);
  await pool.query(
    `INSERT INTO bi_kurs_rates (source, mts, tanggal, jual, beli) VALUES ?
     ON DUPLICATE KEY UPDATE jual = VALUES(jual), beli = VALUES(beli)`,
    [values]
  );
}

async function readCachedRows(pool, source, mts, startDate, endDate) {
  const [rows] = await pool.query(
    `SELECT tanggal, jual, beli FROM bi_kurs_rates WHERE source = ? AND mts = ? AND tanggal BETWEEN ? AND ?`,
    [source, mts, startDate, endDate]
  );
  return rows.map(r => ({
    tanggal: toIsoDate(r.tanggal),
    jual: r.jual === null ? null : Number(r.jual),
    beli: Number(r.beli),
  }));
}

/* ---------------- formatting / date helpers ---------------- */

const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatIndoDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${BULAN_ID[m - 1]} ${y}`;
}

function formatIndoDateRange(startStr, endStr) {
  const [ys, ms] = startStr.split('-').map(Number);
  const [ye, me, de] = endStr.split('-').map(Number);
  const ds = Number(startStr.split('-')[2]);
  if (ys === ye && ms === me) return `${ds} – ${de} ${BULAN_ID[ms - 1]} ${ys}`;
  return `${formatIndoDate(startStr)} – ${formatIndoDate(endStr)}`;
}

function formatRupiah(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '-';
  const [intPart, decPart] = n.toFixed(2).split('.');
  const withDots = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp${withDots},${decPart}`;
}

function toYmd(d) {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

// Anchored on Asia/Jakarta (UTC+7, no DST) "today" regardless of server timezone.
function defaultDateRange() {
  const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const today = new Date(Date.UTC(jakartaNow.getUTCFullYear(), jakartaNow.getUTCMonth(), jakartaNow.getUTCDate()));
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 45);
  const end = new Date(today);
  end.setUTCDate(end.getUTCDate() + 5);
  return { start: toYmd(start), end: toYmd(end) };
}

function validDateStr(s) {
  if (typeof s !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), da = Number(m[3]);
  const d = new Date(Date.UTC(y, mo - 1, da));
  return d.getUTCFullYear() === y && d.getUTCMonth() === mo - 1 && d.getUTCDate() === da;
}

function paginateRows(rows, page, perPage) {
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / perPage));
  const clampedPage = Math.min(Math.max(1, page), totalPages);
  const start = (clampedPage - 1) * perPage;
  return { pageRows: rows.slice(start, start + perPage), page: clampedPage, totalPages, totalRows };
}

module.exports = {
  fetchBiKurs,
  fetchBiKursCached,
  ensureBiKursTable,
  ensureBiKursTableReady,
  persistRows,
  readCachedRows,
  formatIndoDate,
  formatIndoDateRange,
  formatRupiah,
  defaultDateRange,
  validDateStr,
  paginateRows,
  toIsoDate,
};
