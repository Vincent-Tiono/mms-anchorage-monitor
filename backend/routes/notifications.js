const express = require('express');
const pool = require('../db/pool');
const { ready } = require('../lib/notifications');
const { MASTER_CHAT_THREAD_WHERE, CUSTOMER_CHAT_THREAD_WHERE } = require('../lib/chatInbox');

const router = express.Router();

// Master sees the broadcast queue; a Shipper sees only notifications targeted
// at its own customer_id (never another tenant's).
function scopeWhere(req) {
  if (req.user.role === 'master') return { clause: 'audience_role = ?', params: ['master'] };
  return { clause: 'audience_role = ? AND customer_id = ?', params: ['customer', req.user.customerId] };
}

// category is only a real axis for Master (operator vs pengawasan streams sharing
// one bell — see lib/notifications.js); a Shipper's own notifications all default
// to 'operator' so this just falls back harmlessly for them.
function resolveCategory(req) {
  return req.query.category === 'pengawasan' ? 'pengawasan' : 'operator';
}

router.get('/', async (req, res) => {
  await ready;
  const category = resolveCategory(req);
  const { clause, params } = scopeWhere(req);
  const [rows] = await pool.query(
    `SELECT id, customer_id, book_number, message, category, read_at, created_at FROM notifications
     WHERE ${clause} AND category = ? ORDER BY created_at DESC LIMIT 5`,
    [...params, category]
  );
  // Unread counts per category so the panel's filter toggle can show a badge per
  // tab, and the bell badge itself always reflects the total across both streams
  // regardless of which one is currently open.
  const [[counts]] = await pool.query(
    `SELECT
       SUM(CASE WHEN category = 'operator' AND read_at IS NULL THEN 1 ELSE 0 END) AS operatorUnread,
       SUM(CASE WHEN category = 'pengawasan' AND read_at IS NULL THEN 1 ELSE 0 END) AS pengawasanUnread
     FROM notifications WHERE ${clause}`,
    params
  );
  const categoryUnread = {
    operator: Number(counts.operatorUnread) || 0,
    pengawasan: Number(counts.pengawasanUnread) || 0,
  };
  // Sidebar Chat badge — the sum of the Chat inbox's per-thread unread counts,
  // riding this existing poll instead of a second timer. Same thread filter as
  // the inbox list (lib/chatInbox.js) so the two can never disagree.
  const isMaster = req.user.role === 'master';
  const [[chatCounts]] = await pool.query(
    `SELECT COUNT(*) AS n FROM notifications n
     JOIN booking_orders bo ON bo.customer_id = n.customer_id AND bo.book_number = n.book_number
     WHERE n.read_at IS NULL AND n.audience_role = ?
       ${isMaster ? '' : 'AND n.customer_id = ?'}
       AND (${isMaster ? MASTER_CHAT_THREAD_WHERE : CUSTOMER_CHAT_THREAD_WHERE})`,
    isMaster ? ['master'] : ['customer', req.user.customerId]
  );
  res.json({
    chatUnread: Number(chatCounts.n) || 0,
    items: rows.map(r => ({
      id: r.id,
      customerId: r.customer_id,
      bookNumber: r.book_number,
      message: r.message,
      category: r.category,
      read: !!r.read_at,
      createdAt: r.created_at,
    })),
    category,
    categoryUnread,
    unreadCount: categoryUnread.operator + categoryUnread.pengawasan,
  });
});

router.post('/:id/read', async (req, res) => {
  await ready;
  const { clause, params } = scopeWhere(req);
  await pool.query(
    `UPDATE notifications SET read_at = NOW() WHERE id = ? AND ${clause}`,
    [req.params.id, ...params]
  );
  res.json({ ok: true });
});

router.post('/read-all', async (req, res) => {
  await ready;
  const category = resolveCategory(req);
  const { clause, params } = scopeWhere(req);
  await pool.query(
    `UPDATE notifications SET read_at = NOW() WHERE read_at IS NULL AND category = ? AND ${clause}`,
    [category, ...params]
  );
  res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
  await ready;
  const { clause, params } = scopeWhere(req);
  await pool.query(
    `DELETE FROM notifications WHERE id = ? AND ${clause}`,
    [req.params.id, ...params]
  );
  res.json({ ok: true });
});

// Scoped to the active category only — "hapus semua" in the Operator tab must not
// silently wipe unread Pengawasan notifications the user isn't even looking at.
router.delete('/', async (req, res) => {
  await ready;
  const category = resolveCategory(req);
  const { clause, params } = scopeWhere(req);
  await pool.query(`DELETE FROM notifications WHERE category = ? AND ${clause}`, [category, ...params]);
  res.json({ ok: true });
});

module.exports = router;
