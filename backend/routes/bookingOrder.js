const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const pool = require('../db/pool');
const { resolveCustomerId, requireCustomerWrite, requireMaster } = require('../middleware/auth');
const { MAX_UPLOAD_BYTES, uploadFileFilter, uploadOrReject, sendInlinePreview } = require('../lib/uploadSafety');
const { notify, markChatRead, ready: notificationsReady } = require('../lib/notifications');
const { parseIndoDateTime } = require('../lib/dateFormat');
const { CUSTOMER_CHAT_THREAD_WHERE } = require('../lib/chatInbox');
const { registerOrderWithCustoms, customsLockViolation } = require('../lib/customsRegistration');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(8).toString('hex');
    cb(null, `bo-${req.user.customerId}-${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({ storage, limits: { fileSize: MAX_UPLOAD_BYTES }, fileFilter: uploadFileFilter });

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS booking_orders (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      book_number VARCHAR(64) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'EDITING',
      shipping_type VARCHAR(50),
      vessel VARCHAR(255),
      vessel_type VARCHAR(50),
      pbm VARCHAR(255),
      eta VARCHAR(20),
      cargo_loading_plan VARCHAR(30),
      final_cargo VARCHAR(30),
      completed_loading VARCHAR(30),
      join_cargo TINYINT(1) NOT NULL DEFAULT 0,
      join_cargo_code VARCHAR(50),
      detail JSON,
      review JSON,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_customer_book (customer_id, book_number)
    ) ENGINE=InnoDB
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS booking_order_vessels (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      nama_kapal VARCHAR(255) NOT NULL,
      grt VARCHAR(50),
      flag VARCHAR(100),
      kode_imo VARCHAR(50),
      tahun_dibuat VARCHAR(10),
      panjang_kapal VARCHAR(20),
      lebar_kapal VARCHAR(20),
      draft_depan VARCHAR(20),
      draft_belakang VARCHAR(20),
      call_sign VARCHAR(50),
      dwt VARCHAR(20),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_customer_vessel (customer_id, nama_kapal)
    ) ENGINE=InnoDB
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS booking_order_loading_points (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      nama VARCHAR(255) NOT NULL,
      kode VARCHAR(50),
      latitude VARCHAR(30),
      longitude VARCHAR(30),
      description TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_customer_point (customer_id, nama)
    ) ENGINE=InnoDB
  `);
}
const ready = ensureTable();

function asJson(v) {
  if (v == null) return v;
  return typeof v === 'string' ? JSON.parse(v) : v;
}

function rowToApi(r) {
  const detail = asJson(r.detail) || null;
  return {
    status: r.status,
    shippingType: r.shipping_type,
    buyer: detail && detail.buyer,
    destinationNation: detail && detail.destinationNation,
    destinationPort: detail && detail.destinationPort,
    etd: detail && detail.etd,
    layCanFrom: detail && detail.layCanFrom,
    layCanTo: detail && detail.layCanTo,
    agent: detail && detail.agent,
    surveyor: detail && detail.surveyor,
    vessel: r.vessel,
    vesselType: r.vessel_type,
    pbm: r.pbm,
    bookNumber: r.book_number,
    eta: r.eta,
    cargoLoadingPlan: r.cargo_loading_plan,
    finalCargo: r.final_cargo,
    completedLoading: r.completed_loading,
    joinCargo: !!r.join_cargo,
    joinCargoCode: r.join_cargo_code,
    masukKpAt: r.masuk_kp_at || null,
    mulaiMuatAt: r.mulai_muat_at || null,
    selesaiMuatAt: r.selesai_muat_at || null,
    detail,
    review: asJson(r.review) || null,
  };
}

// Shared wording so the "submitted" and "decided" notifications read as one
// consistent family: "Booking Order {bookNumber} <clause>."
function boSubmittedMessage(bookNumber) {
  return `Booking Order ${bookNumber} menunggu persetujuan Anda.`;
}
function boDecisionMessage(bookNumber, decision, message) {
  return decision === 'APPROVED'
    ? `Booking Order ${bookNumber} telah disetujui.`
    : `Booking Order ${bookNumber} ditolak${message ? `: ${message}` : '.'}`;
}
function boPebSubmittedMessage(bookNumber) {
  return `Booking Order ${bookNumber}: Dokumen PEB diajukan, menunggu persetujuan Anda.`;
}
function boPebDecisionMessage(bookNumber, decision, message) {
  return decision === 'APPROVED'
    ? `Booking Order ${bookNumber} berstatus Cleared Outbound.`
    : `Dokumen PEB Booking Order ${bookNumber} ditolak${message ? `: ${message}` : '.'}`;
}
function boChatNotifMessage(bookNumber, senderName) {
  return `Booking Order ${bookNumber}: pesan baru dari ${senderName}.`;
}

router.get('/', async (req, res) => {
  await ready;
  await notificationsReady;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? ORDER BY id DESC', [customerId]);
  // Chat read receipts (WhatsApp-style ticks): each audience's last "opened the
  // thread" timestamp, read off the same notifications rows the unread badges use
  // (see POST /:bookNumber/chat and /:bookNumber/chat/read below).
  const [readRows] = await pool.query(
    `SELECT book_number, audience_role, MAX(read_at) AS read_at FROM (
       SELECT book_number, audience_role, read_at FROM notifications
       WHERE customer_id = ? AND book_number IS NOT NULL AND read_at IS NOT NULL
       UNION ALL
       SELECT book_number, audience_role, read_at FROM chat_reads WHERE customer_id = ?
     ) t GROUP BY book_number, audience_role`,
    [customerId, customerId]
  );
  const readMap = new Map(readRows.map(r => [`${r.book_number}:${r.audience_role}`, r.read_at]));
  res.json(rows.map(r => ({
    ...rowToApi(r),
    chatRead: {
      master: readMap.get(`${r.book_number}:master`) || null,
      customer: readMap.get(`${r.book_number}:customer`) || null,
    },
  })));
});

// Shipper Chat inbox (CONTEXT.md "Chat inbox") — the Shipper-side mirror of
// GET /api/master/chats: this Shipper's own threads, including ones with no
// messages yet on an order that's awaiting/has a Master decision, so a thread can
// be started from the inbox. Any order that already has messages stays listed
// whatever its status (a CANCELED one reads fine, it just can't be posted to).
router.get('/chats', async (req, res) => {
  await ready;
  await notificationsReady;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query(
    `SELECT bo.book_number, bo.vessel, bo.status, bo.review FROM booking_orders bo
     WHERE bo.customer_id = ? AND (${CUSTOMER_CHAT_THREAD_WHERE})
     ORDER BY bo.id DESC`,
    [customerId]
  );
  const [unreadRows] = await pool.query(
    `SELECT book_number, COUNT(*) AS n FROM notifications
     WHERE audience_role = 'customer' AND customer_id = ? AND read_at IS NULL AND book_number IS NOT NULL
     GROUP BY book_number`,
    [customerId]
  );
  const unreadMap = new Map(unreadRows.map(r => [r.book_number, r.n]));

  const threads = rows.map(r => {
    const messages = asJson(r.review)?.chatMessages || [];
    const last = messages[messages.length - 1] || null;
    return {
      bookNumber: r.book_number,
      vessel: r.vessel,
      status: r.status,
      lastMessage: last ? last.text : '',
      lastSenderRole: last ? last.senderRole : null,
      lastAt: last ? last.at : null,
      messageCount: messages.length,
      unreadCount: unreadMap.get(r.book_number) || 0,
    };
  });
  // Unread first, then most recently active; threads with no messages yet sink
  // to the bottom (lastAt null), keeping the SQL's newest-order-first among them.
  threads.sort((a, b) => {
    if (!!a.unreadCount !== !!b.unreadCount) return a.unreadCount ? -1 : 1;
    return new Date(b.lastAt || 0) - new Date(a.lastAt || 0);
  });
  res.json(threads);
});

// Master-only: booking orders across ALL customers, for the read-only "Tongkang (Barges)" view.
router.get('/master-list', requireMaster, async (req, res) => {
  await ready;
  const [rows] = await pool.query(`
    SELECT bo.*, c.name AS customer_name
    FROM booking_orders bo
    JOIN customers c ON c.id = bo.customer_id
    ORDER BY bo.id DESC
  `);
  res.json(rows.map(r => ({ ...rowToApi(r), customerId: r.customer_id, customerName: r.customer_name })));
});

// Mirrors the required-cell checks on the Order Tunggal / Tambah form
// (frontend/js/bookingOrder.js bofNextStep) so a direct API call can't bypass them.
function validateBookingOrderPayload(b) {
  const missing = [];
  if (!(b.bookNumber || '').trim()) missing.push('bookNumber');
  if (!(b.vessel || '').trim()) missing.push('vessel');
  const d = b.detail || {};
  if (!(b.vesselType || d.vesselCategory || '').trim()) missing.push('vesselType');
  if (!(d.loadingPoint || '').trim()) missing.push('loadingPoint');
  if (!(d.destinationNation || '').trim()) missing.push('destinationNation');
  if (!(d.destinationPort || '').trim()) missing.push('destinationPort');
  if (!(d.scopeOfWork || '').trim()) missing.push('scopeOfWork');
  if (!(b.eta || d.eta || '').trim()) missing.push('eta');
  if (!(d.etd || '').trim()) missing.push('etd');
  if (!(d.layCanFrom || '').trim()) missing.push('layCanFrom');
  if (!(d.layCanTo || '').trim()) missing.push('layCanTo');
  if (!(d.payloadType || '').trim()) missing.push('payloadType');
  if (!(d.stowagePlan || '').trim()) missing.push('stowagePlan');
  if (!(d.agent || '').trim()) missing.push('agent');
  if (!(d.surveyor || '').trim()) missing.push('surveyor');

  const review = b.review || {};
  const sis = Array.isArray(review.shippingInstructions) ? review.shippingInstructions : [];
  if (!sis.length) missing.push('shippingInstructions');
  sis.forEach((r, i) => {
    if (!(r.value || '').trim()) missing.push(`shippingInstructions[${i}].value`);
    if (!(r.consignee || '').trim()) missing.push(`shippingInstructions[${i}].consignee`);
    if (!(r.notifyParty || '').trim()) missing.push(`shippingInstructions[${i}].notifyParty`);
    if (!r.storedFilename) missing.push(`shippingInstructions[${i}].file`);
  });
  const f3ds = Array.isArray(review.form3Ds) ? review.form3Ds : [];
  if (!f3ds.length) missing.push('form3Ds');
  f3ds.forEach((r, i) => {
    if (!(r.value || '').trim()) missing.push(`form3Ds[${i}].value`);
    if (!r.storedFilename) missing.push(`form3Ds[${i}].file`);
  });
  return missing;
}

router.post('/', requireCustomerWrite, async (req, res) => {
  await ready;
  const b = req.body || {};
  const bookNumber = (b.bookNumber || '').trim();
  const vessel = (b.vessel || '').trim();
  const status = b.status || 'EDITING';
  // Full validation only gates the transition into REQUESTED (Next Step) — a plain
  // Save persists an incomplete EDITING draft with no required-field check.
  if (status === 'REQUESTED') {
    const missing = validateBookingOrderPayload(b);
    if (missing.length) {
      return res.status(400).json({ error: 'Field wajib belum lengkap: ' + missing.join(', ') });
    }
  }
  try {
    await pool.query(
      `INSERT INTO booking_orders
        (customer_id, book_number, status, shipping_type, vessel, vessel_type, pbm, eta,
         cargo_loading_plan, final_cargo, completed_loading, join_cargo, join_cargo_code, detail, review,
         eta_dt, etd_dt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.customerId,
        bookNumber,
        status,
        b.shippingType || '',
        vessel,
        b.vesselType || '',
        b.pbm || '-',
        b.eta || '',
        b.cargoLoadingPlan || '',
        b.finalCargo || '0.000',
        b.completedLoading || '',
        b.joinCargo ? 1 : 0,
        b.joinCargoCode || '',
        JSON.stringify(b.detail || {}),
        JSON.stringify(b.review || {}),
        parseIndoDateTime(b.eta || ''),
        parseIndoDateTime((b.detail && b.detail.etd) || ''),
      ]
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Nomor booking sudah ada.' });
    throw err;
  }
  if (status === 'REQUESTED') {
    await notify({ audienceRole: 'master', customerId: req.user.customerId, bookNumber, message: boSubmittedMessage(bookNumber) });
  }
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, bookNumber]);
  res.status(201).json(rowToApi(rows[0]));
});

// See docs/adr/0007-collapse-form3d-multistage-status-to-single-approval.md — the only
// two statuses a Shipper may never set directly; they're reachable only through the
// Master's dedicated /decision route below.
const MASTER_ONLY_STATUSES = new Set(['APPROVED', 'REJECTED', 'PEB_SUBMITTED', 'CLEARED_OUTBOUND']);

// docs/adr/0018 — once the Dokumen PEB is submitted the whole order is frozen: no
// order edits, barge updates, Dokumen Pelengkap uploads or cancel. Only Percakapan
// (chat) stays open. Master's peb-decision route is the only way out.
const PEB_LOCKED_STATUSES = new Set(['PEB_SUBMITTED', 'CLEARED_OUTBOUND']);
const PEB_LOCKED_ERROR = 'Booking order terkunci karena Dokumen PEB sudah diajukan.';

router.put('/:bookNumber', requireCustomerWrite, async (req, res) => {
  await ready;
  const b = req.body || {};
  // Not validated with validateBookingOrderPayload: this route also serves the
  // Booking Order Review page's partner/surveyor/barge-only saves, which never
  // carry the Tambah-form fields (layCanFrom, agent, ...) and must stay editable
  // even for bookings created before that validation existed.
  const [existingRows] = await pool.query(
    'SELECT id, status, masuk_kp_at, review FROM booking_orders WHERE customer_id = ? AND book_number = ?',
    [req.user.customerId, req.params.bookNumber]
  );
  const existing = existingRows[0];
  if (!existing) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (PEB_LOCKED_STATUSES.has(existing.status)) return res.status(409).json({ error: PEB_LOCKED_ERROR });
  const lockError = await customsLockViolation(existing, b.review || {});
  if (lockError) return res.status(409).json({ error: lockError });

  const nextStatus = b.status || existing.status;
  // Only block an actual transition into a Master-only status — a plain Save that
  // merely preserves an already-APPROVED/REJECTED status must stay allowed,
  // otherwise the Shipper could never edit/save again after a decision was made.
  if (nextStatus !== existing.status && MASTER_ONLY_STATUSES.has(nextStatus)) {
    return res.status(403).json({ error: 'Status ini hanya dapat diubah oleh Master.' });
  }
  // An APPROVED order may keep its approval while the Shipper updates Barge Schedule /
  // Partner Assignment / Surveyor, but never the Form 3D that Master approved — any
  // Form 3D change must drop it back to EDITING/REQUESTED for a fresh decision.
  if (existing.status === 'APPROVED' && nextStatus === 'APPROVED') {
    const form3dKey = (review) => JSON.stringify((Array.isArray(review?.form3Ds) ? review.form3Ds : [])
      .map(f => [f.value || '', f.consignee || '', f.notifyParty || '', f.storedFilename || null]));
    if (form3dKey(asJson(existing.review)) !== form3dKey(b.review)) {
      return res.status(409).json({ error: 'Perubahan Form 3D memerlukan persetujuan ulang Master.' });
    }
  }
  // REQUESTED is pending Master's decision, but the Shipper may still edit it here:
  // Save resets it to EDITING (must be resubmitted), and Submit Request re-validates
  // and re-sends REQUESTED directly with the new data — both are fine, Master always
  // reviews whatever data is on the row when they decide (docs/adr/0007...).
  // APPROVED is editable too: changing the Form 3D drops it back to EDITING (or
  // straight to REQUESTED via Submit Request), so the change needs Master's decision
  // again; barge/partner/surveyor edits may keep the approval (see above). CANCELED stays terminal — a plain Save
  // that preserves it is allowed, but no route may move the order out of it.
  // REJECTED is not terminal: it resubmits back to EDITING via this same route.
  if (existing.status === 'CANCELED' && nextStatus !== existing.status) {
    return res.status(409).json({ error: 'Booking order ini sudah final dan tidak dapat diubah.' });
  }
  if (nextStatus === 'REQUESTED') {
    const missing = validateBookingOrderPayload(b);
    if (missing.length) return res.status(400).json({ error: 'Field wajib belum lengkap: ' + missing.join(', ') });
  }
  const [result] = await pool.query(
    `UPDATE booking_orders SET
       status = ?, shipping_type = ?, vessel = ?, vessel_type = ?, pbm = ?, eta = ?,
       cargo_loading_plan = ?, final_cargo = ?, completed_loading = ?, join_cargo = ?,
       join_cargo_code = ?, detail = ?, review = ?, eta_dt = ?, etd_dt = ?
     WHERE customer_id = ? AND book_number = ?`,
    [
      nextStatus,
      b.shippingType || '',
      b.vessel || '',
      b.vesselType || '',
      b.pbm || '-',
      b.eta || '',
      b.cargoLoadingPlan || '',
      b.finalCargo || '0.000',
      b.completedLoading || '',
      b.joinCargo ? 1 : 0,
      b.joinCargoCode || '',
      JSON.stringify(b.detail || {}),
      JSON.stringify(b.review || {}),
      parseIndoDateTime(b.eta || ''),
      parseIndoDateTime((b.detail && b.detail.etd) || ''),
      req.user.customerId,
      req.params.bookNumber,
    ]
  );
  if (!result.affectedRows) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (nextStatus === 'REQUESTED') {
    await notify({ audienceRole: 'master', customerId: req.user.customerId, bookNumber: req.params.bookNumber, message: boSubmittedMessage(req.params.bookNumber) });
  }
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, req.params.bookNumber]);
  res.json(rowToApi(rows[0]));
});

// Loading happens after submission, so once REQUESTED (locked above) or APPROVED the
// Shipper may still record a barge trip's Cargo Aktual and upload its LHV/Draft Survey/
// SK/SKAB files and its actual discharge times — but the schedule itself (tug/barge/jetty/times) and the trip list
// (no add/remove) stay frozen until Master reopens it via Reject (back to EDITING).
const BARGE_UPDATE_STATUSES = new Set(['REQUESTED', 'APPROVED']);

router.put('/:bookNumber/barges/:index', requireCustomerWrite, async (req, res) => {
  await ready;
  const index = Number(req.params.index);
  const [existingRows] = await pool.query(
    'SELECT id, status, review FROM booking_orders WHERE customer_id = ? AND book_number = ?',
    [req.user.customerId, req.params.bookNumber]
  );
  const existing = existingRows[0];
  if (!existing) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (PEB_LOCKED_STATUSES.has(existing.status)) return res.status(409).json({ error: PEB_LOCKED_ERROR });
  if (!BARGE_UPDATE_STATUSES.has(existing.status)) {
    return res.status(409).json({ error: 'Barge hanya dapat diperbarui setelah Booking Order diajukan.' });
  }
  const review = asJson(existing.review) || {};
  const barges = Array.isArray(review.barges) ? review.barges : [];
  if (!Number.isInteger(index) || index < 0 || index >= barges.length) {
    return res.status(404).json({ error: 'Barge tidak ditemukan.' });
  }
  const b = req.body || {};
  const barge = { ...barges[index] };
  if (b.aktual !== undefined) barge.aktual = Number(b.aktual) || 0;
  // Actual discharge times happen after submission too, so they stay editable here.
  for (const k of ['actualEta', 'commenceDischarge', 'completeDischarge']) {
    if (b[k] !== undefined) barge[k] = String(b[k] || '').trim().slice(0, 20);
  }
  if (b.lhvStoredFilename !== undefined) {
    barge.lhvStoredFilename = b.lhvStoredFilename;
    barge.lhvFileName = b.lhvFileName || '';
    barge.lhv = true;
  }
  if (b.coaStoredFilename !== undefined) {
    barge.coaStoredFilename = b.coaStoredFilename;
    barge.coaFileName = b.coaFileName || '';
    barge.coa = true;
  }
  if (b.skStoredFilename !== undefined) {
    barge.skStoredFilename = b.skStoredFilename;
    barge.skFileName = b.skFileName || '';
    barge.sk = true;
  }
  if (b.skabStoredFilename !== undefined) {
    barge.skabStoredFilename = b.skabStoredFilename;
    barge.skabFileName = b.skabFileName || '';
    barge.skab = true;
  }
  barges[index] = barge;
  review.barges = barges;
  await pool.query(
    'UPDATE booking_orders SET review = ? WHERE customer_id = ? AND book_number = ?',
    [JSON.stringify(review), req.user.customerId, req.params.bookNumber]
  );
  // The Bea Cukai barge row's tonnage is the trip's Cargo Aktual, which only exists once
  // loading is under way — keep it in step with each recorded figure.
  if (b.aktual !== undefined && barge.bcBargeId) {
    await pool.query(
      'UPDATE barges SET jumlah_muatan_tongkang = ? WHERE id = ? AND booking_order_id = ?',
      [Number(barge.aktual) || null, barge.bcBargeId, existing.id]
    );
  }
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, req.params.bookNumber]);
  res.json(rowToApi(rows[0]));
});

// Vessel actual arrival / actual departure (datetime-local "YYYY-MM-DDTHH:mm") — recorded
// as the vessel physically arrives/leaves, so like the barge actuals they're saved on
// their own, without dropping an approved order back to EDITING. Kept in review JSON.
const ACTUAL_TIME_FIELDS = ['actualArrivalAt', 'actualDepartureAt'];
const ACTUAL_TIME_STATUSES = new Set(['EDITING', 'REQUESTED', 'APPROVED']);
const ACTUAL_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

router.put('/:bookNumber/actual-times', requireCustomerWrite, async (req, res) => {
  await ready;
  const [existingRows] = await pool.query(
    'SELECT id, status, review FROM booking_orders WHERE customer_id = ? AND book_number = ?',
    [req.user.customerId, req.params.bookNumber]
  );
  const existing = existingRows[0];
  if (!existing) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (PEB_LOCKED_STATUSES.has(existing.status)) return res.status(409).json({ error: PEB_LOCKED_ERROR });
  if (!ACTUAL_TIME_STATUSES.has(existing.status)) {
    return res.status(409).json({ error: 'Waktu aktual tidak dapat diubah pada status ini.' });
  }
  const b = req.body || {};
  const review = asJson(existing.review) || {};
  for (const k of ACTUAL_TIME_FIELDS) {
    if (b[k] === undefined) continue;
    const v = String(b[k] || '').trim();
    if (v && !ACTUAL_TIME_RE.test(v)) return res.status(400).json({ error: 'Format tanggal/waktu tidak valid.' });
    review[k] = v;
  }
  await pool.query(
    'UPDATE booking_orders SET review = ? WHERE customer_id = ? AND book_number = ?',
    [JSON.stringify(review), req.user.customerId, req.params.bookNumber]
  );
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, req.params.bookNumber]);
  res.json(rowToApi(rows[0]));
});

// A Booking Order is never hard-deleted once created — only soft-canceled, and only
// while still a draft or awaiting decision (docs/adr/0007...). The row is kept so its
// history stays visible on the Shipping Order list.
const CANCELABLE_STATUSES = new Set(['EDITING', 'REQUESTED']);

router.post('/:bookNumber/cancel', requireCustomerWrite, async (req, res) => {
  await ready;
  const [existingRows] = await pool.query(
    'SELECT status, masuk_kp_at FROM booking_orders WHERE customer_id = ? AND book_number = ?',
    [req.user.customerId, req.params.bookNumber]
  );
  const existing = existingRows[0];
  if (!existing) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (PEB_LOCKED_STATUSES.has(existing.status)) return res.status(409).json({ error: PEB_LOCKED_ERROR });
  if (!CANCELABLE_STATUSES.has(existing.status)) {
    return res.status(409).json({ error: 'Booking order tidak dapat dibatalkan pada status ini.' });
  }
  // A vessel already inside the Kawasan Pabean can't be undone by a Shipper click —
  // it stays in the Pengawasan pipeline (docs/adr/0015); cancel goes via the operator.
  if (existing.masuk_kp_at) {
    return res.status(409).json({ error: 'Vessel sudah masuk Kawasan Pabean. Hubungi operator untuk membatalkan.' });
  }
  await pool.query(
    'UPDATE booking_orders SET status = ? WHERE customer_id = ? AND book_number = ?',
    ['CANCELED', req.user.customerId, req.params.bookNumber]
  );
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, req.params.bookNumber]);
  res.json(rowToApi(rows[0]));
});

// --- Booking Order decision (Master's one write action — docs/adr/0007...) ---

router.post('/:bookNumber/decision', requireMaster, async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const decision = req.body?.decision;
  const message = (req.body?.message || '').trim();
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    return res.status(400).json({ error: 'decision must be APPROVED or REJECTED' });
  }
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  const row = rows[0];
  if (!row) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (row.status !== 'REQUESTED') {
    return res.status(409).json({ error: 'Booking order tidak sedang menunggu keputusan.' });
  }

  const review = asJson(row.review) || {};
  const now = new Date().toISOString();
  if (decision === 'APPROVED') {
    review.form3Ds = (Array.isArray(review.form3Ds) ? review.form3Ds : []).map(f => ({ ...f, valid: 'Valid' }));
    // Registers the order's Form 3Ds and barge trips with the Bea Cukai module at
    // PROSES_PENELITIAN — the customs entry decision is made later in Penelitian,
    // not by this operator approval (docs/adr/0015).
    await registerOrderWithCustoms({ bookingOrder: row, review, user: req.user });
  }
  review.form3DDecidedBy = { id: req.user.sub, name: req.user.name };
  review.form3DDecidedAt = now;
  review.chatMessages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
  if (message) {
    review.chatMessages.push({ senderId: req.user.sub, senderName: req.user.name, senderRole: 'master', senderTag: 'operator', text: message, at: now });
  }

  const nextStatus = decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
  await pool.query(
    'UPDATE booking_orders SET status = ?, review = ? WHERE customer_id = ? AND book_number = ?',
    [nextStatus, JSON.stringify(review), customerId, req.params.bookNumber]
  );
  await notify({
    audienceRole: 'customer',
    customerId,
    bookNumber: req.params.bookNumber,
    message: boDecisionMessage(req.params.bookNumber, decision, message),
  });
  const [updated] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  res.json(rowToApi(updated[0]));
});

// --- Percakapan (chat thread) — open to Shipper and Master alike, see CONTEXT.md ---

router.post('/:bookNumber/chat', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const text = (req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });

  const [rows] = await pool.query('SELECT status, review FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  if (!rows[0]) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  // CANCELED is terminal — its thread stays readable but closed to everyone
  // (Shipper, Master, and the Bea Cukai card alike).
  if (rows[0].status === 'CANCELED') return res.status(400).json({ error: 'Booking order dibatalkan.' });
  const review = asJson(rows[0].review) || {};
  review.chatMessages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
  // senderTag distinguishes which hat a Master user wore when posting — there is no
  // separate Bea Cukai role (ADR-0008), so beaCukai.js's chat card passes
  // source: 'pengawasan' on this same endpoint (see bcChatSend) to tag itself, rather
  // than a new role. Only trust the client's claim for a master sender; a customer
  // has no such distinction.
  const senderTag = req.user.role === 'master' && req.body?.source === 'pengawasan' ? 'pengawasan' : 'operator';
  review.chatMessages.push({
    senderId: req.user.sub, senderName: req.user.name, senderRole: req.user.role,
    ...(req.user.role === 'master' ? { senderTag } : {}),
    text, at: new Date().toISOString(),
  });

  await pool.query('UPDATE booking_orders SET review = ? WHERE customer_id = ? AND book_number = ?', [JSON.stringify(review), customerId, req.params.bookNumber]);
  // Each side notifies the other — this feeds both the Master Chat module's unread
  // badge (see /api/master/chats) and the customer's own notification bell, and the
  // resulting read_at timestamps are what the chat's WhatsApp-style ticks read off
  // (see GET / above and /:bookNumber/chat/read below).
  const notifyAudience = req.user.role === 'master' ? 'customer' : 'master';
  await notify({ audienceRole: notifyAudience, customerId, bookNumber: req.params.bookNumber, message: boChatNotifMessage(req.params.bookNumber, req.user.name) });
  res.json({ chatMessages: review.chatMessages });
});

// Shipper marks a thread's messages from Master as read (mirrors POST
// /api/master/chats/:bookNumber/read) — drives the chat's blue double-check ticks.
router.post('/:bookNumber/chat/read', async (req, res) => {
  await notificationsReady;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  await pool.query(
    `UPDATE notifications SET read_at = NOW()
     WHERE read_at IS NULL AND audience_role = 'customer' AND customer_id = ? AND book_number = ?`,
    [customerId, req.params.bookNumber]
  );
  await markChatRead('customer', customerId, req.params.bookNumber);
  res.json({ ok: true });
});

// --- File uploads (Shipping Instruction / Form 3D / Barge LHV & COA) ---

router.post('/:bookNumber/upload', requireCustomerWrite, uploadOrReject(upload.single('file')), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file' });
  res.json({ storedFilename: req.file.filename, originalFilename: req.file.originalname });
});

// Stored filenames are always generated by the multer `storage.filename` above
// (bo-<customerId>-<16 hex chars><ext>) — reject anything that doesn't match
// this exact shape so a crafted storedFilename (e.g. an encoded "../") can
// never reach path.join(UPLOAD_DIR, ...) below.
const STORED_FILENAME_RE = /^bo-(\d+)-[0-9a-f]{16}(\.[a-zA-Z0-9]+)?$/;

function requireOwnedFile(req, res, next) {
  const customerId = resolveCustomerId(req);
  const match = STORED_FILENAME_RE.exec(req.params.storedFilename);
  if (!customerId || !match || Number(match[1]) !== customerId) {
    return res.status(404).json({ error: 'file not found' });
  }
  next();
}

router.get('/file/:storedFilename', requireOwnedFile, (req, res) => {
  const filePath = path.join(UPLOAD_DIR, req.params.storedFilename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'file not found' });
  res.download(filePath, req.query.name || req.params.storedFilename);
});

router.get('/file/:storedFilename/preview', requireOwnedFile, (req, res) => {
  const filePath = path.join(UPLOAD_DIR, req.params.storedFilename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'file not found' });
  sendInlinePreview(res, filePath, req.query.name || req.params.storedFilename, req.params.storedFilename);
});

// --- Dokumen Pelengkap (SK / SKAB / Time Sheet) — the shipper's
// loading-completion documents, read by Bea Cukai Penelitian Tab 4/5 off form_3d's
// dokumen_*_stored columns (backend/routes/beaCukai.js). That module is Master-only
// and read-only on customer-owned data (ADR-0002/0008), so the Shipper's own upload
// lives here instead, next to their other file routes. Each successful upload fires
// a 'pengawasan' notification — this is the real event Bea Cukai's process-exception
// alerting (C.7/D.4) hooks off, not a stub. ---
const DOKAP_TYPES = {
  'stowage-plan': { storedCol: 'dokumen_stowage_plan_stored', originalCol: 'dokumen_stowage_plan_original', label: 'SK' },
  'ship-particular': { storedCol: 'dokumen_ship_particular_stored', originalCol: 'dokumen_ship_particular_original', label: 'SKAB' },
  'time-sheet': { storedCol: 'dokumen_time_sheet_stored', originalCol: 'dokumen_time_sheet_original', label: 'Time Sheet' },
  'peb': { storedCol: 'dokumen_peb_stored', originalCol: 'dokumen_peb_original', label: 'Dokumen PEB' },
};

router.get('/:bookNumber/dokap', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [[bo]] = await pool.query('SELECT id FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  if (!bo) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  const [[f3d]] = await pool.query(
    `SELECT form_3d_number, dokumen_stowage_plan_stored, dokumen_stowage_plan_original,
            dokumen_ship_particular_stored, dokumen_ship_particular_original,
            dokumen_time_sheet_stored, dokumen_time_sheet_original,
            dokumen_peb_stored, dokumen_peb_original
     FROM form_3d WHERE booking_order_id = ? ORDER BY id DESC LIMIT 1`,
    [bo.id]
  );
  if (!f3d) return res.json({ formNumber: null, stowagePlan: null, shipParticular: null, timeSheet: null, peb: null });
  res.json({
    formNumber: f3d.form_3d_number,
    stowagePlan: f3d.dokumen_stowage_plan_stored ? { stored: f3d.dokumen_stowage_plan_stored, original: f3d.dokumen_stowage_plan_original } : null,
    shipParticular: f3d.dokumen_ship_particular_stored ? { stored: f3d.dokumen_ship_particular_stored, original: f3d.dokumen_ship_particular_original } : null,
    timeSheet: f3d.dokumen_time_sheet_stored ? { stored: f3d.dokumen_time_sheet_stored, original: f3d.dokumen_time_sheet_original } : null,
    peb: f3d.dokumen_peb_stored ? { stored: f3d.dokumen_peb_stored, original: f3d.dokumen_peb_original } : null,
  });
});

router.post('/:bookNumber/dokap/:docType', requireCustomerWrite, uploadOrReject(upload.single('file')), async (req, res) => {
  await ready;
  const type = DOKAP_TYPES[req.params.docType];
  if (!type) return res.status(400).json({ error: 'invalid docType' });
  if (!req.file) return res.status(400).json({ error: 'no file' });
  const customerId = req.user.customerId;
  const [[bo]] = await pool.query('SELECT id, status FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  if (!bo) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (PEB_LOCKED_STATUSES.has(bo.status)) return res.status(409).json({ error: PEB_LOCKED_ERROR });
  const [[f3d]] = await pool.query(
    'SELECT id, form_3d_number FROM form_3d WHERE booking_order_id = ? AND customer_id = ? ORDER BY id DESC LIMIT 1',
    [bo.id, customerId]
  );
  if (!f3d) return res.status(409).json({ error: 'Form 3D belum terdaftar di sistem Bea Cukai untuk booking order ini.' });
  await pool.query(
    `UPDATE form_3d SET ${type.storedCol} = ?, ${type.originalCol} = ? WHERE id = ?`,
    [req.file.filename, req.file.originalname, f3d.id]
  );
  await notify({
    audienceRole: 'master', category: 'pengawasan', customerId, bookNumber: req.params.bookNumber,
    message: `Booking Order ${req.params.bookNumber}: ${type.label} untuk Form 3D ${f3d.form_3d_number} diunggah.`,
  });
  res.json({ storedFilename: req.file.filename, originalFilename: req.file.originalname });
});

// --- Submit Dokumen PEB / Master's Cleared Outbound decision (docs/adr/0018) ---

router.post('/:bookNumber/peb/submit', requireCustomerWrite, async (req, res) => {
  await ready;
  const customerId = req.user.customerId;
  const [[bo]] = await pool.query(
    'SELECT id, status, selesai_muat_at FROM booking_orders WHERE customer_id = ? AND book_number = ?',
    [customerId, req.params.bookNumber]
  );
  if (!bo) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (bo.status !== 'APPROVED') {
    return res.status(409).json({ error: 'Dokumen PEB hanya dapat diajukan untuk booking order yang berstatus Approved.' });
  }
  if (!bo.selesai_muat_at) {
    return res.status(409).json({ error: 'Dokumen PEB baru dapat diajukan setelah pemuatan selesai.' });
  }
  const [[f3d]] = await pool.query(
    'SELECT dokumen_peb_stored, dokumen_time_sheet_stored FROM form_3d WHERE booking_order_id = ? AND customer_id = ? ORDER BY id DESC LIMIT 1',
    [bo.id, customerId]
  );
  if (!f3d || !f3d.dokumen_time_sheet_stored) return res.status(400).json({ error: 'Unggah Time Sheet terlebih dahulu.' });
  if (!f3d.dokumen_peb_stored) return res.status(400).json({ error: 'Unggah Dokumen PEB terlebih dahulu.' });

  // Status guard in the WHERE makes a double click a no-op instead of a second notification.
  const [result] = await pool.query(
    "UPDATE booking_orders SET status = 'PEB_SUBMITTED' WHERE id = ? AND status = 'APPROVED'",
    [bo.id]
  );
  if (!result.affectedRows) return res.status(409).json({ error: 'Booking order tidak dapat diajukan pada status ini.' });
  await notify({ audienceRole: 'master', customerId, bookNumber: req.params.bookNumber, message: boPebSubmittedMessage(req.params.bookNumber) });
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE id = ?', [bo.id]);
  res.json(rowToApi(rows[0]));
});

router.post('/:bookNumber/peb-decision', requireMaster, async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const decision = req.body?.decision;
  const message = (req.body?.message || '').trim();
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    return res.status(400).json({ error: 'decision must be APPROVED or REJECTED' });
  }
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  const row = rows[0];
  if (!row) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (row.status !== 'PEB_SUBMITTED') {
    return res.status(409).json({ error: 'Dokumen PEB tidak sedang menunggu keputusan.' });
  }

  const review = asJson(row.review) || {};
  const now = new Date().toISOString();
  review.pebDecidedBy = { id: req.user.sub, name: req.user.name };
  review.pebDecidedAt = now;
  review.chatMessages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
  if (message) {
    review.chatMessages.push({ senderId: req.user.sub, senderName: req.user.name, senderRole: 'master', senderTag: 'operator', text: message, at: now });
  }
  // Reject reopens the order at APPROVED (unlocked) so the Shipper can replace the PEB and resubmit.
  const nextStatus = decision === 'APPROVED' ? 'CLEARED_OUTBOUND' : 'APPROVED';
  const [result] = await pool.query(
    "UPDATE booking_orders SET status = ?, review = ? WHERE id = ? AND status = 'PEB_SUBMITTED'",
    [nextStatus, JSON.stringify(review), row.id]
  );
  if (!result.affectedRows) return res.status(409).json({ error: 'Dokumen PEB tidak sedang menunggu keputusan.' });
  await notify({
    audienceRole: 'customer', customerId, bookNumber: req.params.bookNumber,
    message: boPebDecisionMessage(req.params.bookNumber, decision, message),
  });
  const [updated] = await pool.query('SELECT * FROM booking_orders WHERE id = ?', [row.id]);
  res.json(rowToApi(updated[0]));
});

// --- Vessel & Loading Point masters (used by the Booking Order form) ---

function vesselToApi(r) {
  return {
    namaKapal: r.nama_kapal, grt: r.grt, flag: r.flag, kodeImo: r.kode_imo,
    tahunDibuat: r.tahun_dibuat, panjangKapal: r.panjang_kapal, lebarKapal: r.lebar_kapal,
    draftDepan: r.draft_depan, draftBelakang: r.draft_belakang, callSign: r.call_sign, dwt: r.dwt,
  };
}

router.get('/vessels', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM booking_order_vessels WHERE customer_id = ? ORDER BY nama_kapal', [customerId]);
  res.json(rows.map(vesselToApi));
});

router.post('/vessels', requireCustomerWrite, async (req, res) => {
  await ready;
  const b = req.body || {};
  const namaKapal = (b.namaKapal || '').trim();
  if (!namaKapal) return res.status(400).json({ error: 'Nama Kapal wajib diisi.' });
  await pool.query(
    `INSERT INTO booking_order_vessels
      (customer_id, nama_kapal, grt, flag, kode_imo, tahun_dibuat, panjang_kapal, lebar_kapal, draft_depan, draft_belakang, call_sign, dwt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE grt = VALUES(grt), flag = VALUES(flag), kode_imo = VALUES(kode_imo),
       tahun_dibuat = VALUES(tahun_dibuat), panjang_kapal = VALUES(panjang_kapal), lebar_kapal = VALUES(lebar_kapal),
       draft_depan = VALUES(draft_depan), draft_belakang = VALUES(draft_belakang), call_sign = VALUES(call_sign), dwt = VALUES(dwt)`,
    [
      req.user.customerId, namaKapal, (b.grt || '').trim(), (b.flag || '').trim(), (b.kodeImo || '').trim(),
      (b.tahunDibuat || '').trim(), (b.panjangKapal || '').trim(), (b.lebarKapal || '').trim(),
      (b.draftDepan || '').trim(), (b.draftBelakang || '').trim(), (b.callSign || '').trim(), (b.dwt || '').trim(),
    ]
  );
  res.status(201).json({ ok: true });
});

function loadingPointToApi(r) {
  return { nama: r.nama, kode: r.kode, latitude: r.latitude, longitude: r.longitude, description: r.description };
}

router.get('/loading-points', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM booking_order_loading_points WHERE customer_id = ? ORDER BY nama', [customerId]);
  res.json(rows.map(loadingPointToApi));
});

router.post('/loading-points', requireCustomerWrite, async (req, res) => {
  await ready;
  const b = req.body || {};
  const nama = (b.nama || '').trim();
  const kode = (b.kode || '').trim();
  if (!nama || !kode) return res.status(400).json({ error: 'Nama dan Kode Loading Point wajib diisi.' });
  await pool.query(
    `INSERT INTO booking_order_loading_points (customer_id, nama, kode, latitude, longitude, description)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE kode = VALUES(kode), latitude = VALUES(latitude), longitude = VALUES(longitude), description = VALUES(description)`,
    [req.user.customerId, nama, kode, (b.latitude || '').trim(), (b.longitude || '').trim(), (b.description || '').trim()]
  );
  res.status(201).json({ ok: true });
});

module.exports = router;
