// One-time, idempotent migration: retrofits multi-tenancy onto the existing single-tenant DB.
// See docs/adr/0001-multi-tenancy-via-customer-id.md
//
// Usage:
//   node scripts/migrate-multi-tenancy.js                (dry run — prints planned steps only)
//   node scripts/migrate-multi-tenancy.js --commit        (applies them)
//   node scripts/migrate-multi-tenancy.js --commit --master=someone@example.com
//     (defaults to PDP_MASTER_EMAIL env var, then pdpdigital2026@gmail.com)

const pool = require('../db/pool');

const COMMIT = process.argv.includes('--commit');
const masterArg = process.argv.find(a => a.startsWith('--master='));
const MASTER_EMAIL = (masterArg && masterArg.split('=')[1]) || process.env.PDP_MASTER_EMAIL || 'pdpdigital2026@gmail.com';

async function columnExists(table, column) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0].n > 0;
}

async function tableExists(table) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  );
  return rows[0].n > 0;
}

async function fkExists(table, constraintName) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
    [table, constraintName]
  );
  return rows[0].n > 0;
}

const steps = [];
function step(description, fn) {
  steps.push({ description, fn });
}

step('CREATE TABLE customers', async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS customers (
      id INT PRIMARY KEY AUTO_INCREMENT,
      name VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);
});

step('seed the first customer from company_general_info (or a fallback name) if customers is empty', async () => {
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM customers');
  if (n > 0) return;
  let name = 'Customer 1';
  if (await tableExists('company_general_info')) {
    const [rows] = await pool.query('SELECT nama_pt FROM company_general_info ORDER BY id LIMIT 1');
    if (rows[0]?.nama_pt) name = rows[0].nama_pt;
  }
  await pool.query('INSERT INTO customers (name) VALUES (?)', [name]);
});

async function firstCustomerId() {
  const [rows] = await pool.query('SELECT id FROM customers ORDER BY id LIMIT 1');
  return rows[0].id;
}

step('users: add role, customer_id columns', async () => {
  if (!(await columnExists('users', 'role'))) {
    await pool.query(`ALTER TABLE users ADD COLUMN role ENUM('customer','master') NOT NULL DEFAULT 'customer'`);
  }
  if (!(await columnExists('users', 'customer_id'))) {
    await pool.query('ALTER TABLE users ADD COLUMN customer_id INT NULL');
  }
  if (!(await fkExists('users', 'fk_users_customer'))) {
    await pool.query('ALTER TABLE users ADD CONSTRAINT fk_users_customer FOREIGN KEY (customer_id) REFERENCES customers(id)');
  }
});

step('users: backfill customer_id for existing rows, set the master account', async () => {
  const customerId = await firstCustomerId();
  await pool.query('UPDATE users SET customer_id = ? WHERE customer_id IS NULL', [customerId]);
  const [result] = await pool.query(
    `UPDATE users SET role = 'master', customer_id = NULL WHERE email = ?`,
    [MASTER_EMAIL]
  );
  if (result.affectedRows === 0) {
    console.warn(`  ! no user found with email ${MASTER_EMAIL} — nobody was promoted to master. Re-run with --master=<email> once that account exists.`);
  }
});

const COMPANY_TABLES = ['company_general_info', 'company_penanggung_jawab', 'company_operator_pelaksana', 'company_kontak_keuangan'];
for (const table of COMPANY_TABLES) {
  step(`${table}: add customer_id, backfill, constrain`, async () => {
    if (!(await tableExists(table))) return;
    if (!(await columnExists(table, 'customer_id'))) {
      await pool.query(`ALTER TABLE ${table} ADD COLUMN customer_id INT NULL`);
    }
    const customerId = await firstCustomerId();
    await pool.query(`UPDATE ${table} SET customer_id = ? WHERE customer_id IS NULL`, [customerId]);
    await pool.query(`ALTER TABLE ${table} MODIFY COLUMN customer_id INT NOT NULL`);
    const [[{ n: uniqueExists }]] = await pool.query(
      `SELECT COUNT(*) AS n FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = 'uniq_customer'`,
      [table]
    );
    if (!uniqueExists) {
      await pool.query(`ALTER TABLE ${table} ADD UNIQUE KEY uniq_customer (customer_id)`);
    }
    if (!(await fkExists(table, `fk_${table}_customer`))) {
      await pool.query(`ALTER TABLE ${table} ADD CONSTRAINT fk_${table}_customer FOREIGN KEY (customer_id) REFERENCES customers(id)`);
    }
  });
}

for (const table of ['operation', 'vessel_scheduler']) {
  step(`${table}: add customer_id, backfill, constrain`, async () => {
    if (!(await tableExists(table))) return;
    if (!(await columnExists(table, 'customer_id'))) {
      await pool.query(`ALTER TABLE ${table} ADD COLUMN customer_id INT NULL`);
    }
    const customerId = await firstCustomerId();
    await pool.query(`UPDATE ${table} SET customer_id = ? WHERE customer_id IS NULL`, [customerId]);
    await pool.query(`ALTER TABLE ${table} MODIFY COLUMN customer_id INT NOT NULL`);
    if (!(await fkExists(table, `fk_${table}_customer`))) {
      await pool.query(`ALTER TABLE ${table} ADD CONSTRAINT fk_${table}_customer FOREIGN KEY (customer_id) REFERENCES customers(id)`);
    }
  });
}

step('company_documents: add customer_id + expiry_date, backfill, switch PK to (customer_id, doc_type)', async () => {
  if (!(await tableExists('company_documents'))) return;
  if (!(await columnExists('company_documents', 'customer_id'))) {
    await pool.query('ALTER TABLE company_documents ADD COLUMN customer_id INT NULL');
  }
  if (!(await columnExists('company_documents', 'expiry_date'))) {
    await pool.query('ALTER TABLE company_documents ADD COLUMN expiry_date DATE NULL');
  }
  const customerId = await firstCustomerId();
  await pool.query('UPDATE company_documents SET customer_id = ? WHERE customer_id IS NULL', [customerId]);
  await pool.query('ALTER TABLE company_documents MODIFY COLUMN customer_id INT NOT NULL');

  const [[pk]] = await pool.query(
    `SELECT GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'company_documents' AND INDEX_NAME = 'PRIMARY'
     GROUP BY INDEX_NAME`
  );
  if (pk?.cols !== 'customer_id,doc_type') {
    await pool.query('ALTER TABLE company_documents DROP PRIMARY KEY, ADD PRIMARY KEY (customer_id, doc_type)');
  }
  if (!(await fkExists('company_documents', 'fk_company_documents_customer'))) {
    await pool.query('ALTER TABLE company_documents ADD CONSTRAINT fk_company_documents_customer FOREIGN KEY (customer_id) REFERENCES customers(id)');
  }
});

async function main() {
  console.log(COMMIT ? 'Applying multi-tenancy migration...' : 'DRY RUN — pass --commit to apply. Planned steps:');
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
