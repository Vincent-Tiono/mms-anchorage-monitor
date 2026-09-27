// One-time, idempotent migration: adds the exporter-registration fields the customer's
// field changes asked for (meeting notes Section IV-A) to company_general_info — the
// Shipper is the exporter of record in this business, so these live alongside the
// rest of the company profile rather than a new table.
//
// Usage:
//   node scripts/migrate-add-exporter-fields.js            (dry run — prints planned steps only)
//   node scripts/migrate-add-exporter-fields.js --commit    (applies them)

const pool = require('../db/pool');

const COMMIT = process.argv.includes('--commit');

async function columnExists(table, column) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0].n > 0;
}

const NEW_COLUMNS = [
  { name: 'id_eksportir', ddl: 'VARCHAR(100)' },
  { name: 'nomor_eksportir_terdaftar', ddl: 'VARCHAR(100)' },
  { name: 'tanggal_berlaku_eksportir_terdaftar', ddl: 'VARCHAR(20)' },
];

const steps = [];
function step(description, fn) {
  steps.push({ description, fn });
}

for (const col of NEW_COLUMNS) {
  step(`ALTER TABLE company_general_info ADD COLUMN ${col.name}`, async () => {
    if (await columnExists('company_general_info', col.name)) return;
    await pool.query(`ALTER TABLE company_general_info ADD COLUMN ${col.name} ${col.ddl}`);
  });
}

async function main() {
  console.log(COMMIT ? 'Applying exporter-fields migration...' : 'DRY RUN — pass --commit to apply. Planned steps:');
  for (const { description, fn } of steps) {
    console.log(`- ${description}`);
    if (COMMIT) await fn();
  }
  if (COMMIT) console.log('Done.');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
