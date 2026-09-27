const express = require('express');
const pool = require('../db/pool');
const {
  fetchBiKursCached, ensureBiKursTableReady, persistRows, readCachedRows,
  defaultDateRange, validDateStr, paginateRows, toIsoDate,
} = require('../lib/biKurs');

const router = express.Router();
const MTS = 'USD';
const PER_PAGE = 15;
const MAX_RETRIES = 5;

const jisdorConfig = {
  endpoint: 'getSubKursJisdor3',
  source: 'jisdor',
  parseRow(fields) {
    if (!fields.tgl_subkursasing || fields.beli_subkursasing === undefined) return null;
    return { tanggal: toIsoDate(fields.tgl_subkursasing), beli: Number(fields.beli_subkursasing) };
  },
};

// Verified against a live getSubKursLokal3 response: fields are tgl_subkurslokal /
// jual_subkurslokal / beli_subkurslokal, not the tanggal/jual/beli guessed earlier.
const kursTengahConfig = {
  endpoint: 'getSubKursLokal3',
  source: 'tengah',
  parseRow(fields) {
    if (!fields.tgl_subkurslokal || fields.jual_subkurslokal === undefined || fields.beli_subkurslokal === undefined) return null;
    return {
      tanggal: toIsoDate(fields.tgl_subkurslokal),
      jual: Number(fields.jual_subkurslokal),
      beli: Number(fields.beli_subkurslokal),
    };
  },
};

const ready = ensureBiKursTableReady(pool);

async function loadSource(config, source, range) {
  const fetched = await fetchBiKursCached(config, MTS, range.start, range.end);
  if (fetched !== null) {
    await persistRows(pool, source, fetched.map(r => ({ mts: MTS, tanggal: r.tanggal, jual: r.jual, beli: r.beli })));
    return { rows: fetched, fetchFailed: false, usingStaleData: false };
  }
  const rows = await readCachedRows(pool, source, MTS, range.start, range.end);
  return { rows, fetchFailed: true, usingStaleData: rows.length > 0 };
}

// Merge jisdor and tengah rows keyed by tanggal into one wide row per date.
function mergeRows(jisdorRows, tengahRows) {
  const byDate = new Map();
  for (const r of jisdorRows) {
    byDate.set(r.tanggal, { tanggal: r.tanggal, jisdorBeli: r.beli, jual: null, beli: null, tengah: null });
  }
  for (const r of tengahRows) {
    const entry = byDate.get(r.tanggal) || { tanggal: r.tanggal, jisdorBeli: null, jual: null, beli: null, tengah: null };
    entry.jual = r.jual;
    entry.beli = r.beli;
    entry.tengah = (r.jual + r.beli) / 2;
    byDate.set(r.tanggal, entry);
  }
  return [...byDate.values()];
}

router.get('/', async (req, res) => {
  await ready;

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const retry = Math.max(0, parseInt(req.query.retry, 10) || 0);
  const range = (validDateStr(req.query.dari) && validDateStr(req.query.sampai))
    ? { start: req.query.dari, end: req.query.sampai }
    : defaultDateRange();

  const [jisdor, tengah] = await Promise.all([
    loadSource(jisdorConfig, 'jisdor', range),
    loadSource(kursTengahConfig, 'tengah', range),
  ]);

  const rows = mergeRows(jisdor.rows, tengah.rows);
  rows.sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));

  const fetchFailed = jisdor.fetchFailed || tengah.fetchFailed;
  const usingStaleData = jisdor.usingStaleData || tengah.usingStaleData;

  const { pageRows, page: clampedPage, totalPages, totalRows } = paginateRows(rows, page, PER_PAGE);
  const shouldAutoReload = fetchFailed && totalRows === 0 && retry < MAX_RETRIES;

  // Full range, ascending, for the trend chart — independent of table pagination.
  const chart = [...rows].sort((a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0));

  res.json({
    rows: pageRows,
    chart,
    page: clampedPage,
    totalPages,
    totalRows,
    fetchFailed,
    usingStaleData,
    retry,
    maxRetries: MAX_RETRIES,
    shouldAutoReload,
    dari: range.start,
    sampai: range.end,
  });
});

module.exports = router;
