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

const PARTNER_TYPES = ['PBM', 'Floating Crane', 'Lainnya'];
const PARTNER_TYPE_SET = new Set(PARTNER_TYPES);

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => {
    const unique = crypto.randomBytes(8).toString('hex');
    cb(null, `partner-${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({ storage, limits: { fileSize: MAX_UPLOAD_BYTES }, fileFilter: uploadFileFilter });

router.get('/types', (req, res) => res.json(PARTNER_TYPES));

router.get('/clients', async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT id, name FROM company_clients WHERE customer_id = ? ORDER BY name', [customerId]);
  res.json(rows);
});

router.post('/clients', requireCustomerWrite, async (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'name required' });
  const customerId = req.user.customerId;
  const [result] = await pool.query('INSERT INTO company_clients (customer_id, name) VALUES (?, ?)', [customerId, name]);
  res.json({ id: result.insertId, name });
});

router.get('/', async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query(
    `SELECT p.id, p.partner_type, p.original_filename, DATE_FORMAT(p.contract_end_date, '%Y-%m-%d') AS contract_end_date, c.name AS client_name
     FROM company_partners p JOIN company_clients c ON c.id = p.client_id
     WHERE p.customer_id = ? ORDER BY p.id DESC`,
    [customerId]
  );
  res.json(rows);
});

router.post('/', requireCustomerWrite, uploadOrReject(upload.single('file')), async (req, res) => {
  const customerId = req.user.customerId;
  const clientId = parseInt(req.body.clientId, 10);
  const partnerType = req.body.partnerType;
  const contractEndDate = req.body.contractEndDate || null;

  if (!req.file) return res.status(400).json({ error: 'no file' });
  if (!Number.isInteger(clientId)) return res.status(400).json({ error: 'clientId required' });
  if (!PARTNER_TYPE_SET.has(partnerType)) return res.status(400).json({ error: 'invalid partnerType' });

  const [clientRows] = await pool.query('SELECT id FROM company_clients WHERE id = ? AND customer_id = ?', [clientId, customerId]);
  if (!clientRows[0]) return res.status(404).json({ error: 'client not found' });

  const [result] = await pool.query(
    `INSERT INTO company_partners (customer_id, client_id, partner_type, original_filename, stored_filename, uploaded_at, contract_end_date)
     VALUES (?, ?, ?, ?, ?, NOW(), ?)`,
    [customerId, clientId, partnerType, req.file.originalname, req.file.filename, contractEndDate]
  );
  res.json({ id: result.insertId });
});

router.get('/:id/file', async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM company_partners WHERE id = ? AND customer_id = ?', [req.params.id, customerId]);
  const doc = rows[0];
  if (!doc) return res.status(404).json({ error: 'not found' });
  res.download(path.join(UPLOAD_DIR, doc.stored_filename), doc.original_filename);
});

router.get('/:id/preview', async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM company_partners WHERE id = ? AND customer_id = ?', [req.params.id, customerId]);
  const doc = rows[0];
  if (!doc) return res.status(404).json({ error: 'not found' });
  sendInlinePreview(res, path.join(UPLOAD_DIR, doc.stored_filename), doc.original_filename, doc.stored_filename);
});

router.delete('/:id', requireCustomerWrite, async (req, res) => {
  const customerId = req.user.customerId;
  const [rows] = await pool.query('SELECT stored_filename FROM company_partners WHERE id = ? AND customer_id = ?', [req.params.id, customerId]);
  const stored = rows[0]?.stored_filename;
  if (!stored) return res.status(404).json({ error: 'not found' });
  fs.unlink(path.join(UPLOAD_DIR, stored), () => {});
  await pool.query('DELETE FROM company_partners WHERE id = ? AND customer_id = ?', [req.params.id, customerId]);
  res.json({ ok: true });
});

module.exports = router;
