const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const pool = require('../db/pool');
const { resolveCustomerId, requireCustomerWrite } = require('../middleware/auth');
const { MAX_UPLOAD_BYTES, uploadFileFilter, uploadOrReject, sendInlinePreview } = require('../lib/uploadSafety');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const DOC_TYPES = [
  { key: 'nib', label: 'NIB' },
  { key: 'npwp', label: 'NPWP' },
  { key: 'ktp-penanggung-jawab', label: 'KTP Penanggung Jawab' },
  { key: 'iup-pkp2b', label: 'IUP/PKP2B' },
  { key: 'ktp-operator-pelaksana', label: 'KTP Operator Pelaksana' },
  { key: 'ktp-keuangan', label: 'KTP Keuangan' },
  { key: 'surat-izin-direksi', label: 'Surat Izin Direksi' },
  { key: 'akta-perusahaan', label: 'Akta Perusahaan' },
  { key: 'wapu', label: 'WAPU' },
  { key: 'dokumen-bebas-pajak', label: 'Dokumen Bebas Pajak' },
];
const DOC_TYPE_KEYS = new Set(DOC_TYPES.map(d => d.key));

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(8).toString('hex');
    cb(null, `${req.params.type}-${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({ storage, limits: { fileSize: MAX_UPLOAD_BYTES }, fileFilter: uploadFileFilter });

function requireKnownType(req, res, next) {
  if (!DOC_TYPE_KEYS.has(req.params.type)) return res.status(404).json({ error: 'unknown doc type' });
  next();
}

router.get('/', async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });

  const [rows] = await pool.query('SELECT * FROM company_documents WHERE customer_id = ?', [customerId]);
  const byType = Object.fromEntries(rows.map(r => [r.doc_type, r]));
  const list = DOC_TYPES.map(d => ({
    key: d.key,
    label: d.label,
    original_filename: byType[d.key]?.original_filename || null,
    uploaded_at: byType[d.key]?.uploaded_at || null,
    expiry_date: byType[d.key]?.expiry_date || null,
  }));
  res.json(list);
});

router.post('/:type', requireCustomerWrite, requireKnownType, uploadOrReject(upload.single('file')), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file' });
  const customerId = req.user.customerId;
  const expiryDate = req.body.expiryDate || null;

  const [existing] = await pool.query(
    'SELECT stored_filename FROM company_documents WHERE customer_id = ? AND doc_type = ?',
    [customerId, req.params.type]
  );
  if (existing[0]?.stored_filename) {
    fs.unlink(path.join(UPLOAD_DIR, existing[0].stored_filename), () => {});
  }

  await pool.query(
    `INSERT INTO company_documents (customer_id, doc_type, original_filename, stored_filename, uploaded_at, expiry_date)
     VALUES (?, ?, ?, ?, NOW(), ?)
     ON DUPLICATE KEY UPDATE original_filename = VALUES(original_filename),
       stored_filename = VALUES(stored_filename), uploaded_at = VALUES(uploaded_at),
       expiry_date = VALUES(expiry_date)`,
    [customerId, req.params.type, req.file.originalname, req.file.filename, expiryDate]
  );
  res.json({ ok: true });
});

router.get('/:type/file', requireKnownType, async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });

  const [rows] = await pool.query(
    'SELECT * FROM company_documents WHERE customer_id = ? AND doc_type = ?',
    [customerId, req.params.type]
  );
  const doc = rows[0];
  if (!doc?.stored_filename) return res.status(404).json({ error: 'no file' });
  res.download(path.join(UPLOAD_DIR, doc.stored_filename), doc.original_filename);
});

router.get('/:type/preview', requireKnownType, async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });

  const [rows] = await pool.query(
    'SELECT * FROM company_documents WHERE customer_id = ? AND doc_type = ?',
    [customerId, req.params.type]
  );
  const doc = rows[0];
  if (!doc?.stored_filename) return res.status(404).json({ error: 'no file' });
  sendInlinePreview(res, path.join(UPLOAD_DIR, doc.stored_filename), doc.original_filename, doc.stored_filename);
});

router.delete('/:type', requireCustomerWrite, requireKnownType, async (req, res) => {
  const customerId = req.user.customerId;
  const [rows] = await pool.query(
    'SELECT stored_filename FROM company_documents WHERE customer_id = ? AND doc_type = ?',
    [customerId, req.params.type]
  );
  const stored = rows[0]?.stored_filename;
  if (stored) fs.unlink(path.join(UPLOAD_DIR, stored), () => {});
  await pool.query('DELETE FROM company_documents WHERE customer_id = ? AND doc_type = ?', [customerId, req.params.type]);
  res.json({ ok: true });
});

module.exports = router;
