const express = require('express');
const pool = require('../db/pool');
const { resolveCustomerId } = require('../middleware/auth');

const router = express.Router();

const STATUSES = ['EDITING', 'REQUESTED', 'APPROVED', 'PEB_SUBMITTED', 'CLEARED_OUTBOUND', 'REJECTED', 'CANCELED'];
const ETA_RE = /^(\d{2})-(\d{2})-(\d{4})/;
const TOP_N = 5;

// Periode (see CONTEXT.md): an order — and every barge trip on it — belongs to its
// ETA month, falling back to its creation month for drafts with no ETA yet. One date
// per order keeps the status counts and the cargo totals covering the same orders.
function orderPeriod(r) {
  const m = ETA_RE.exec((r.eta || '').trim());
  if (m) return { year: Number(m[3]), month: Number(m[2]) };
  const c = r.created_at ? new Date(r.created_at) : null;
  if (!c || isNaN(c)) return null;
  return { year: c.getFullYear(), month: c.getMonth() + 1 };
}

// GET /api/dashboard?year=2026&month=9  (omit both for "Semua waktu")
// Shipper Dasbor: Booking Order counts per status plus Cargo Aktual for the selected
// Periode. Cargo figures are per-trip sums of review.barges[] aktual (CONTEXT.md
// "Cargo Aktual"): CANCELED orders are excluded, and a trip with no aktual yet is
// not yet loaded, so it counts for nothing.
router.get('/', async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });

  const year = parseInt(req.query.year, 10);
  const month = parseInt(req.query.month, 10);
  const filterYear = Number.isInteger(year) ? year : null;
  const filterMonth = filterYear && Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;

  const [rows] = await pool.query(
    'SELECT book_number, status, vessel, eta, review, created_at FROM booking_orders WHERE customer_id = ?',
    [customerId]
  );

  const years = new Set([new Date().getFullYear()]);
  const statusCounts = Object.fromEntries(STATUSES.map(s => [s, 0]));
  const cargo = { aktual: 0, loadedTrips: 0 };
  const orders = [];

  for (const r of rows) {
    const period = orderPeriod(r);
    if (period) years.add(period.year);
    if (filterYear && (!period || period.year !== filterYear)) continue;
    if (filterMonth && period.month !== filterMonth) continue;

    if (r.status in statusCounts) statusCounts[r.status] += 1;
    if (r.status === 'CANCELED') continue;

    const review = typeof r.review === 'string' ? JSON.parse(r.review) : (r.review || {});
    const barges = Array.isArray(review.barges) ? review.barges : [];
    const order = { bookNumber: r.book_number, vessel: r.vessel || '-', aktual: 0, trips: 0 };
    for (const b of barges) {
      const aktual = Number(b.aktual) || 0;
      if (!aktual) continue;
      cargo.loadedTrips += 1;
      cargo.aktual += aktual;
      order.aktual += aktual;
      order.trips += 1;
    }
    if (order.trips) orders.push(order);
  }

  res.json({
    period: { year: filterYear, month: filterMonth },
    years: Array.from(years).sort((a, b) => b - a),
    statusCounts,
    totalOrders: STATUSES.reduce((s, k) => s + statusCounts[k], 0),
    cargo,
    topOrders: orders.sort((a, b) => b.aktual - a.aktual).slice(0, TOP_N),
  });
});

module.exports = router;
