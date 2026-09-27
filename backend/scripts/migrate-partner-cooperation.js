// One-time, idempotent migration: creates the tables backing the Partner Cooperation module.
//
// Usage:
//   node scripts/migrate-partner-cooperation.js            (dry run — prints planned steps only)
//   node scripts/migrate-partner-cooperation.js --commit    (applies them)

const pool = require('../db/pool');

const COMMIT = process.argv.includes('--commit');

async function tableExists(table) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  );
  return rows[0].n > 0;
}

const steps = [];
function step(description, fn) {
  steps.push({ description, fn });
}

step('CREATE TABLE company_clients', async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS company_clients (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      name VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_company_clients_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
    ) ENGINE=InnoDB
  `);
});

step('CREATE TABLE company_partners', async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS company_partners (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      client_id INT NOT NULL,
      partner_type VARCHAR(50) NOT NULL,
      original_filename VARCHAR(255) NOT NULL,
      stored_filename VARCHAR(255) NOT NULL,
      uploaded_at TIMESTAMP NULL,
      contract_end_date DATE NULL,
      CONSTRAINT fk_company_partners_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
      CONSTRAINT fk_company_partners_client FOREIGN KEY (client_id) REFERENCES company_clients(id)
    ) ENGINE=InnoDB
  `);
});

async function main() {
  console.log(COMMIT ? 'Applying partner-cooperation migration...' : 'DRY RUN — pass --commit to apply. Planned steps:');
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
