// One-time, idempotent data fix for docs/adr/0019. barges.jumlah_muatan_tongkang used to be
// filled from each trip's Cargo Plan; it now carries the trip's Cargo Aktual. This copies the
// aktual figure from review.barges[] onto every registered barges row (NULL when no aktual yet).
//
// Usage:
//   node scripts/sync-barge-tonnage-from-aktual.js            (dry run — lists changes only)
//   node scripts/sync-barge-tonnage-from-aktual.js --commit    (applies them)

const pool = require('../db/pool');

const COMMIT = process.argv.includes('--commit');

function asJson(v) {
  if (v == null) return v;
  return typeof v === 'string' ? JSON.parse(v) : v;
}

async function main() {
  const [orders] = await pool.query('SELECT id, book_number, review FROM booking_orders WHERE review IS NOT NULL');
  let changed = 0;
  for (const bo of orders) {
    const review = asJson(bo.review) || {};
    for (const b of Array.isArray(review.barges) ? review.barges : []) {
      if (!b.bcBargeId) continue;
      const aktual = Number(b.aktual) || null;
      const [[row]] = await pool.query('SELECT jumlah_muatan_tongkang AS j FROM barges WHERE id = ?', [b.bcBargeId]);
      if (!row || (row.j == null ? null : Number(row.j)) === aktual) continue;
      console.log(`- ${bo.book_number} / ${b.barge}: ${row.j} -> ${aktual}`);
      changed++;
      if (COMMIT) await pool.query('UPDATE barges SET jumlah_muatan_tongkang = ? WHERE id = ?', [aktual, b.bcBargeId]);
    }
  }
  console.log(`${changed} barge row(s) ${COMMIT ? 'updated' : 'would change (DRY RUN — pass --commit to apply)'}.`);
  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
