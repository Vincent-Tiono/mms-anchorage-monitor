const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const pool = require('../db/pool');
const { resolveCustomerId, requireCustomerWrite, requireMaster } = require('../middleware/auth');
const { uploadFileFilter, uploadOrReject, sendInlinePreview } = require('../lib/uploadSafety');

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
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: uploadFileFilter });

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS booking_orders (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      book_number VARCHAR(64) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'REQUESTED',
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
  return {
    status: r.status,
    shippingType: r.shipping_type,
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
    detail: asJson(r.detail) || null,
    review: asJson(r.review) || null,
  };
}

router.get('/', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? ORDER BY id DESC', [customerId]);
  res.json(rows.map(rowToApi));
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
  const missing = validateBookingOrderPayload(b);
  if (missing.length) {
    return res.status(400).json({ error: 'Field wajib belum lengkap: ' + missing.join(', ') });
  }
  try {
    await pool.query(
      `INSERT INTO booking_orders
        (customer_id, book_number, status, shipping_type, vessel, vessel_type, pbm, eta,
         cargo_loading_plan, final_cargo, completed_loading, join_cargo, join_cargo_code, detail, review)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.customerId,
        bookNumber,
        b.status || 'REQUESTED',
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
      ]
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Nomor booking sudah ada.' });
    throw err;
  }
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, bookNumber]);
  res.status(201).json(rowToApi(rows[0]));
});

// See docs/adr/0006-form3d-approval-narrow-exception-to-master-read-only.md — the only
// two statuses a Customer may never set directly; they're reachable only through the
// Master's dedicated /form3d-decision route below.
const MASTER_ONLY_STATUSES = new Set(['FORM3D_APPROVED', 'FORM3D_REJECTED']);

router.put('/:bookNumber', requireCustomerWrite, async (req, res) => {
  await ready;
  const b = req.body || {};
  // Not validated with validateBookingOrderPayload: this route also serves the
  // Booking Order Review page's partner/surveyor/barge-only saves, which never
  // carry the Tambah-form fields (layCanFrom, agent, ...) and must stay editable
  // even for bookings created before that validation existed.
  const [existingRows] = await pool.query(
    'SELECT status FROM booking_orders WHERE customer_id = ? AND book_number = ?',
    [req.user.customerId, req.params.bookNumber]
  );
  const existing = existingRows[0];
  if (!existing) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });

  const nextStatus = b.status || existing.status;
  // Only block an actual transition into a Master-only status — a plain Save that
  // merely preserves an already-FORM3D_APPROVED/REJECTED status must stay allowed,
  // otherwise the Customer could never edit/save again after a decision was made.
  if (nextStatus !== existing.status && MASTER_ONLY_STATUSES.has(nextStatus)) {
    return res.status(403).json({ error: 'Status ini hanya dapat diubah oleh Master.' });
  }
  // Locked while awaiting Master's Form 3D decision (docs/adr/0006...): Customer
  // can't edit or resubmit until Reject reopens it.
  if (existing.status === 'FORM3D_REQUESTED') {
    return res.status(409).json({ error: 'Booking order terkunci, menunggu keputusan Form 3D dari Master.' });
  }
  if (nextStatus === 'FORM3D_REQUESTED') {
    const missing = validateBookingOrderPayload(b);
    if (missing.length) return res.status(400).json({ error: 'Field wajib belum lengkap: ' + missing.join(', ') });
  }
  const [result] = await pool.query(
    `UPDATE booking_orders SET
       status = ?, shipping_type = ?, vessel = ?, vessel_type = ?, pbm = ?, eta = ?,
       cargo_loading_plan = ?, final_cargo = ?, completed_loading = ?, join_cargo = ?,
       join_cargo_code = ?, detail = ?, review = ?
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
      req.user.customerId,
      req.params.bookNumber,
    ]
  );
  if (!result.affectedRows) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, req.params.bookNumber]);
  res.json(rowToApi(rows[0]));
});

router.delete('/:bookNumber', requireCustomerWrite, async (req, res) => {
  await ready;
  const [result] = await pool.query('DELETE FROM booking_orders WHERE customer_id = ? AND book_number = ?', [req.user.customerId, req.params.bookNumber]);
  if (!result.affectedRows) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  res.json({ ok: true });
});

// --- Form 3D approval (Master's one write action — docs/adr/0006...) ---

router.post('/:bookNumber/form3d-decision', requireMaster, async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const decision = req.body?.decision;
  const message = (req.body?.message || '').trim();
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    return res.status(400).json({ error: 'decision must be APPROVED or REJECTED' });
  }
  if (decision === 'REJECTED' && !message) {
    return res.status(400).json({ error: 'Pesan penolakan wajib diisi.' });
  }

  const [rows] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  const row = rows[0];
  if (!row) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  if (row.status !== 'FORM3D_REQUESTED') {
    return res.status(409).json({ error: 'Booking order tidak sedang menunggu keputusan Form 3D.' });
  }

  const review = asJson(row.review) || {};
  const now = new Date().toISOString();
  if (decision === 'APPROVED') {
    review.form3Ds = (Array.isArray(review.form3Ds) ? review.form3Ds : []).map(f => ({ ...f, valid: 'Valid' }));
  }
  review.form3DDecidedBy = { id: req.user.sub, name: req.user.name };
  review.form3DDecidedAt = now;
  review.chatMessages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
  if (message) {
    review.chatMessages.push({ senderId: req.user.sub, senderName: req.user.name, senderRole: 'master', text: message, at: now });
  }

  const nextStatus = decision === 'APPROVED' ? 'FORM3D_APPROVED' : 'FORM3D_REJECTED';
  await pool.query(
    'UPDATE booking_orders SET status = ?, review = ? WHERE customer_id = ? AND book_number = ?',
    [nextStatus, JSON.stringify(review), customerId, req.params.bookNumber]
  );
  const [updated] = await pool.query('SELECT * FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  res.json(rowToApi(updated[0]));
});

// --- Percakapan (chat thread) — open to Customer and Master alike, see CONTEXT.md ---

router.post('/:bookNumber/chat', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const text = (req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });

  const [rows] = await pool.query('SELECT review FROM booking_orders WHERE customer_id = ? AND book_number = ?', [customerId, req.params.bookNumber]);
  if (!rows[0]) return res.status(404).json({ error: 'Booking order tidak ditemukan.' });
  const review = asJson(rows[0].review) || {};
  review.chatMessages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
  review.chatMessages.push({
    senderId: req.user.sub, senderName: req.user.name, senderRole: req.user.role,
    text, at: new Date().toISOString(),
  });

  await pool.query('UPDATE booking_orders SET review = ? WHERE customer_id = ? AND book_number = ?', [JSON.stringify(review), customerId, req.params.bookNumber]);
  res.json({ chatMessages: review.chatMessages });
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
