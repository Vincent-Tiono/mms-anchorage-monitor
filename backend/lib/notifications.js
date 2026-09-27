const pool = require('../db/pool');

async function columnExists(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return row.n > 0;
}
async function addColumnIfMissing(table, column, ddl) {
  if (await columnExists(table, column)) return;
  await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INT PRIMARY KEY AUTO_INCREMENT,
      audience_role VARCHAR(20) NOT NULL,
      customer_id INT NULL,
      book_number VARCHAR(64),
      message VARCHAR(255) NOT NULL,
      read_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);
  // A Master user's bell carries two streams sharing audience_role='master': ordinary
  // anchorage-operator notifications (Booking Order submit/decision/chat) and Bea Cukai
  // supervision ones. category splits them for the panel's filter toggle instead of
  // adding a third audience_role. The DEFAULT backfills every pre-existing row to
  // 'operator', which is correct — they all predate the Bea Cukai module.
  // Per-thread "last opened" marker for the chat's read ticks / unread divider. Kept
  // separate from notifications because those rows are deletable from the bell
  // (DELETE /api/notifications), which would otherwise wipe the read state.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_reads (
      customer_id INT NOT NULL,
      book_number VARCHAR(64) NOT NULL,
      audience_role VARCHAR(20) NOT NULL,
      read_at DATETIME NOT NULL,
      PRIMARY KEY (customer_id, book_number, audience_role)
    ) ENGINE=InnoDB
  `);
  await addColumnIfMissing('notifications', 'category', `VARCHAR(20) NOT NULL DEFAULT 'operator'`);
}
const ready = ensureTable();

// audienceRole 'master' broadcasts to every Master user; 'customer' targets one
// customerId. Message wording must stay consistent across the submit/decision
// call sites in routes/bookingOrder.js: "Booking Order {bookNumber} <clause>."
// category: 'operator' (default) or 'pengawasan' — only meaningful for audience_role
// 'master', see routes/notifications.js's category filter.
async function notify({ audienceRole, customerId = null, bookNumber = null, message, category = 'operator' }) {
  await ready;
  await pool.query(
    'INSERT INTO notifications (audience_role, customer_id, book_number, message, category) VALUES (?, ?, ?, ?, ?)',
    [audienceRole, customerId, bookNumber, message, category]
  );
}

async function markChatRead(audienceRole, customerId, bookNumber) {
  await ready;
  await pool.query(
    `INSERT INTO chat_reads (customer_id, book_number, audience_role, read_at) VALUES (?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE read_at = NOW()`,
    [customerId, bookNumber, audienceRole]
  );
}

module.exports = { ready, notify, markChatRead };
