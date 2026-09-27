const express = require('express');
const pool = require('../db/pool');
const { requireMaster } = require('../middleware/auth');
const { ready: notificationsReady, markChatRead } = require('../lib/notifications');
const { MASTER_CHAT_THREAD_WHERE } = require('../lib/chatInbox');
const { etaDay, etdDay, spanStart, spanEnd, parsePeriodQuery, spanOverlapsPeriod } = require('../lib/orderPeriod');

const router = express.Router();

router.use(requireMaster);

// Aggregate per-customer KPIs for the Master dashboard (ADR-0002: read-only monitoring).
// Vessel count is distinct vessel names across operation/vessel_scheduler free-text columns
// AND booking_orders.vessel (an order's vessel doesn't require a matching operation/scheduler
// row) until ADR-0003 (real Vessel/Barge entities) lands — see docs/adr/0003-vessel-barge-as-real-entities.md.
// Barge count comes from booking_orders.review.barges (see master-list in bookingOrder.js).
router.get('/customers', async (req, res) => {
  const [customers] = await pool.query('SELECT id, name FROM customers ORDER BY name');

  const [vesselRows] = await pool.query(`
    SELECT customer_id, COUNT(DISTINCT name) AS n FROM (
      SELECT customer_id, nama_kapal_tugboat AS name FROM operation WHERE nama_kapal_tugboat <> ''
      UNION
      SELECT customer_id, nama_vessel AS name FROM vessel_scheduler WHERE nama_vessel <> ''
      UNION
      SELECT customer_id, vessel AS name FROM booking_orders WHERE vessel <> ''
    ) t GROUP BY customer_id
  `);
  // Barge trips live in booking_orders.review.barges (JSON) — the same source
  // master-list (bookingOrder.js) returns per order.
  const [bargeRows] = await pool.query(`
    SELECT customer_id, SUM(JSON_LENGTH(review, '$.barges')) AS n FROM booking_orders
    WHERE review IS NOT NULL GROUP BY customer_id
  `);
  const [pendingDocRows] = await pool.query(`
    SELECT customer_id, COUNT(*) AS n FROM company_documents
    WHERE expiry_date IS NOT NULL AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
    GROUP BY customer_id
  `);
  const [lastActivityRows] = await pool.query(`
    SELECT customer_id, MAX(ts) AS ts FROM (
      SELECT customer_id, created_at AS ts FROM operation
      UNION ALL SELECT customer_id, created_at AS ts FROM vessel_scheduler
      UNION ALL SELECT customer_id, uploaded_at AS ts FROM company_documents WHERE uploaded_at IS NOT NULL
      UNION ALL SELECT customer_id, updated_at AS ts FROM company_general_info
    ) t GROUP BY customer_id
  `);

  const toMap = rows => Object.fromEntries(rows.map(r => [r.customer_id, r.n ?? r.ts]));
  const vesselMap = toMap(vesselRows);
  const bargeMap = toMap(bargeRows);
  const pendingDocMap = toMap(pendingDocRows);
  const lastActivityMap = toMap(lastActivityRows);

  res.json(customers.map(c => ({
    id: c.id,
    name: c.name,
    vesselCount: vesselMap[c.id] || 0,
    bargeCount: bargeMap[c.id] || 0,
    pendingDocsCount: pendingDocMap[c.id] || 0,
    lastActivityAt: lastActivityMap[c.id] || null,
  })));
});

// Daftar Booking (CONTEXT.md): the cross-Shipper Booking Order table. Drafts (EDITING) and
// CANCELED orders never appear. `statuses` (Requested / Approved / Cleared Outbound) narrows to any
// combination of those. `customerIds` is a comma list of Shippers to keep (omitted =
// all; present but empty = none). `from`/`to` are inclusive yyyy-MM-dd days matched against the
// order's ETA~ETD span (overlap). ETA/ETD are dd-MM-yyyy strings (etd lives in the detail JSON),
// so they're parsed in SQL; an order with neither date only shows when no Periode is set.
// `all=1` returns every matching row on one page (the CSV export) instead of 10 per page.
const BOOKING_LIST_PAGE_SIZE = 10;
const BOOKING_LIST_STATUSES = ['REQUESTED', 'APPROVED', 'CLEARED_OUTBOUND'];
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

router.get('/booking-list', async (req, res) => {
  const where = [`bo.status NOT IN ('EDITING', 'CANCELED')`];
  const params = [];

  if (req.query.customerIds !== undefined) {
    const ids = String(req.query.customerIds).split(',').map(s => s.trim()).filter(Boolean).map(Number);
    if (ids.some(n => !Number.isInteger(n))) return res.status(400).json({ error: 'invalid customerIds' });
    if (!ids.length) return res.json({ rows: [], total: 0, page: 1, pageSize: BOOKING_LIST_PAGE_SIZE, totalPages: 0 });
    where.push(`bo.customer_id IN (${ids.map(() => '?').join(',')})`);
    params.push(...ids);
  }

  // `statuses` is a comma list of Booking Order statuses to keep (omitted = every listed status).
  if (req.query.statuses !== undefined) {
    const statuses = String(req.query.statuses).split(',').map(s => s.trim()).filter(Boolean);
    if (statuses.some(s => !BOOKING_LIST_STATUSES.includes(s))) return res.status(400).json({ error: 'invalid statuses' });
    if (!statuses.length) return res.json({ rows: [], total: 0, page: 1, pageSize: BOOKING_LIST_PAGE_SIZE, totalPages: 0 });
    where.push(`bo.status IN (${statuses.map(() => '?').join(',')})`);
    params.push(...statuses);
  }

  const { from, to } = req.query;
  if ((from && !ISO_DAY.test(from)) || (to && !ISO_DAY.test(to))) return res.status(400).json({ error: 'invalid from/to' });
  if (from && to && from > to) return res.status(400).json({ error: 'from must not be after to' });

  if (from) { where.push(`${spanEnd} >= ?`); params.push(from); }
  if (to) { where.push(`${spanStart} <= ?`); params.push(to); }

  const fromSql = `FROM booking_orders bo JOIN customers c ON c.id = bo.customer_id WHERE ${where.join(' AND ')}`;
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${fromSql}`, params);

  const all = req.query.all === '1';
  const pageSize = all ? Math.max(total, 1) : BOOKING_LIST_PAGE_SIZE;
  const totalPages = Math.ceil(total / pageSize);
  const requested = parseInt(req.query.page, 10);
  const page = Math.min(Math.max(Number.isInteger(requested) ? requested : 1, 1), Math.max(totalPages, 1));

  const [rows] = await pool.query(
    `SELECT bo.customer_id, c.name AS customer_name, bo.book_number, bo.status, bo.shipping_type,
            bo.vessel, bo.vessel_type, bo.eta, bo.detail
     ${fromSql}
     ORDER BY COALESCE(${etaDay}, ${etdDay}) IS NULL, COALESCE(${etaDay}, ${etdDay}), c.name, bo.book_number
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  res.json({
    rows: rows.map(r => {
      const d = (typeof r.detail === 'string' ? JSON.parse(r.detail) : r.detail) || {};
      return {
        customerId: r.customer_id,
        customerName: r.customer_name,
        bookNumber: r.book_number,
        status: r.status,
        shippingType: r.shipping_type,
        buyer: d.buyer,
        vessel: r.vessel,
        vesselType: r.vessel_type,
        destinationNation: d.destinationNation,
        destinationPort: d.destinationPort,
        eta: r.eta || d.eta,
        etd: d.etd,
        layCanFrom: d.layCanFrom,
        layCanTo: d.layCanTo,
        agent: d.agent,
        surveyor: d.surveyor,
      };
    }),
    total,
    page,
    pageSize,
    totalPages,
  });
});

// Cargo Aktual for the Master dashboard, aggregated per Booking Order and per Shipper.
// Scope is the APPROVED Booking Orders (one per vessel) in the period — the same set as the
// Pengawasan Pabean "Vessel Sedang Proses Muat" card — so an order with no loaded trips yet
// still gets a (zero) row. Source is booking_orders.review.barges[] (each barge trip carries an
// `aktual` figure filled in by the customer — see the Barge Schedule grid in bookingOrder.js).
// Aggregation happens in JS since the figures live inside JSON.
// Optional ?from=&to= (yyyy-MM-dd) keep only orders whose ETA~ETD span overlaps that period (the
// Beranda period picker); omitted = all time.
router.get('/cargo-aktual', async (req, res) => {
  const period = parsePeriodQuery(req.query);
  if (period.error) return res.status(400).json({ error: period.error });
  const overlap = spanOverlapsPeriod(period);
  const [rows] = await pool.query(`
    SELECT bo.id, bo.customer_id, c.name AS customer_name, bo.book_number, bo.vessel, bo.review, bo.detail
    FROM booking_orders bo
    JOIN customers c ON c.id = bo.customer_id
    WHERE bo.status = 'APPROVED' AND ${overlap.sql}
    ORDER BY bo.id ASC
  `, overlap.params);

  const orderMap = new Map();
  const shipperMap = new Map();
  const total = { aktual: 0, trips: 0 };

  const bump = (map, key, name, aktual, extra = {}) => {
    const entry = map.get(key) || { name, ...extra, aktual: 0, trips: 0 };
    entry.aktual += aktual;
    entry.trips += 1;
    map.set(key, entry);
  };

  for (const r of rows) {
    const orderName = r.book_number;
    const detail = (typeof r.detail === 'string' ? JSON.parse(r.detail) : r.detail) || {};
    const destination = detail.destinationNation || detail.destinationPortCode
      ? `${detail.destinationNation || ''}-${detail.destinationPortCode || ''}`
      : '';
    orderMap.set(r.id, { name: orderName, customerId: r.customer_id, bookNumber: r.book_number, vessel: r.vessel || '', destination, aktual: 0, trips: 0 });
    const review = typeof r.review === 'string' ? JSON.parse(r.review) : (r.review || {});
    Object.assign(orderMap.get(r.id), { arrivalAt: review.actualArrivalAt || '', departureAt: review.actualDepartureAt || '' });
    const barges = Array.isArray(review.barges) ? review.barges : [];
    // Loading onto the vessel spans the barge schedule: first trip's Commence Discharge to
    // last trip's Complete Discharge (already "dd-MM-yyyy HH:mm:ss" strings).
    Object.assign(orderMap.get(r.id), {
      commenceLoadingAt: barges.length ? barges[0].commenceDischarge || '' : '',
      completeLoadingAt: barges.length ? barges[barges.length - 1].completeDischarge || '' : '',
    });
    for (const b of barges) {
      const aktual = Number(b.aktual) || 0;
      if (!aktual) continue;
      total.aktual += aktual;
      total.trips += 1;
      bump(orderMap, r.id, orderName, aktual, { customerId: r.customer_id, bookNumber: r.book_number });
      bump(shipperMap, r.customer_id, r.customer_name, aktual, { customerId: r.customer_id });
    }
  }

  const toRows = (map, sortByAktual = true) => {
    const out = Array.from(map.values());
    return sortByAktual ? out.sort((a, b) => b.aktual - a.aktual) : out;
  };

  res.json({
    total,
    byOrder: toRows(orderMap, false),
    byShipper: toRows(shipperMap),
  });
});

// --- Master Chat module: every Booking Order thread with at least one chat message,
// across all customers, with an unread count sourced from the shared notifications
// table (audience 'master') — see backend/routes/bookingOrder.js POST /:bookNumber/chat.

router.get('/chats', async (req, res) => {
  await notificationsReady;
  const [rows] = await pool.query(`
    SELECT bo.customer_id, bo.book_number, bo.vessel, bo.status, bo.review, c.name AS customer_name
    FROM booking_orders bo
    JOIN customers c ON c.id = bo.customer_id
    WHERE ${MASTER_CHAT_THREAD_WHERE}
  `);
  const [unreadRows] = await pool.query(`
    SELECT customer_id, book_number, COUNT(*) AS n
    FROM notifications
    WHERE audience_role = 'master' AND read_at IS NULL AND book_number IS NOT NULL
    GROUP BY customer_id, book_number
  `);
  const unreadMap = new Map(unreadRows.map(r => [`${r.customer_id}:${r.book_number}`, r.n]));

  const threads = rows.map(r => {
    const review = typeof r.review === 'string' ? JSON.parse(r.review) : (r.review || {});
    const messages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
    const last = messages[messages.length - 1] || null;
    return {
      customerId: r.customer_id,
      customerName: r.customer_name,
      bookNumber: r.book_number,
      vessel: r.vessel,
      status: r.status,
      lastMessage: last ? last.text : '',
      lastSenderRole: last ? last.senderRole : null,
      lastAt: last ? last.at : null,
      messageCount: messages.length,
      unreadCount: unreadMap.get(`${r.customer_id}:${r.book_number}`) || 0,
    };
  });
  // Unread threads first, then most recently active.
  threads.sort((a, b) => {
    if (!!a.unreadCount !== !!b.unreadCount) return a.unreadCount ? -1 : 1;
    return new Date(b.lastAt || 0) - new Date(a.lastAt || 0);
  });
  res.json(threads);
});

router.post('/chats/:bookNumber/read', async (req, res) => {
  await notificationsReady;
  const customerId = parseInt(req.query.customerId, 10);
  if (!Number.isInteger(customerId)) return res.status(400).json({ error: 'customerId required' });
  await pool.query(
    `UPDATE notifications SET read_at = NOW()
     WHERE read_at IS NULL AND audience_role = 'master' AND customer_id = ? AND book_number = ?`,
    [customerId, req.params.bookNumber]
  );
  await markChatRead('master', customerId, req.params.bookNumber);
  res.json({ ok: true });
});

module.exports = router;
