// One-time, idempotent data fix for docs/adr/0015. Before that ADR, Master's
// Booking Order Approve inserted each Form 3D straight at bc_status = 'DISETUJUI',
// treating the operator's approval as the customs entry decision. Those rows never
// reached Penelitian Tab 1 or any Beranda card.
//
// A form_3d row at DISETUJUI with no form_3d_entry audit record and an order whose
// masuk_kp_at is still NULL was made by that shortcut, not by customs — it is reset
// to PROSES_PENELITIAN and its order's barge trips are registered (same code path as
// Approve now uses). Seed demo rows carry timestamps or audit records and are left alone.
//
// Usage:
//   node scripts/fix-customs-registration.js            (dry run — lists affected rows only)
//   node scripts/fix-customs-registration.js --commit    (applies the fix)

const pool = require('../db/pool');
const { registerOrderWithCustoms } = require('../lib/customsRegistration');

const COMMIT = process.argv.includes('--commit');

function asJson(v) {
  if (v == null) return v;
  return typeof v === 'string' ? JSON.parse(v) : v;
}

async function main() {
  const [rows] = await pool.query(`
    SELECT f.id, f.form_3d_number, bo.id AS booking_order_id, bo.book_number
    FROM form_3d f
    JOIN booking_orders bo ON bo.id = f.booking_order_id
    WHERE f.bc_status = 'DISETUJUI'
      AND bo.masuk_kp_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM bc_audit_log a WHERE a.entity_type = 'form_3d_entry' AND a.entity_id = f.id)
  `);
  console.log(`${rows.length} Form 3D row(s) approved by the old shortcut${COMMIT ? '' : ' (DRY RUN — pass --commit to apply)'}:`);
  for (const r of rows) console.log(`- ${r.form_3d_number} (Booking Order ${r.book_number})`);
  if (!COMMIT || !rows.length) process.exit(0);

  await pool.query(
    `UPDATE form_3d SET bc_status = 'PROSES_PENELITIAN', decided_by_user_id = NULL, decided_at = NULL WHERE id IN (?)`,
    [rows.map(r => r.id)]
  );

  const orderIds = [...new Set(rows.map(r => r.booking_order_id))];
  const [orders] = await pool.query('SELECT * FROM booking_orders WHERE id IN (?)', [orderIds]);
  for (const bo of orders) {
    const review = asJson(bo.review) || {};
    await registerOrderWithCustoms({ bookingOrder: bo, review, user: null });
    await pool.query('UPDATE booking_orders SET review = ? WHERE id = ?', [JSON.stringify(review), bo.id]);
    console.log(`  registered barges for ${bo.book_number}`);
  }
  console.log('Done.');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
