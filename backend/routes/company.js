const express = require('express');
const pool = require('../db/pool');
const { resolveCustomerId, requireCustomerWrite } = require('../middleware/auth');

const router = express.Router();

const TABLES = {
  general: 'company_general_info',
  'penanggung-jawab': 'company_penanggung_jawab',
  'operator-pelaksana': 'company_operator_pelaksana',
  'kontak-keuangan': 'company_kontak_keuangan',
};

const COLUMNS = {
  general: ['nama_pt', 'email_pt', 'payment_currency', 'bank', 'nib', 'no_rekening', 'npwp',
    'nama_pemilik_rekening', 'alamat_pt', 'no_pkp2b_iup', 'alamat_surat_menyurat',
    'masa_berlaku_pkp2b_iup', 'tanda_registrasi_perusahaan', 'tanggal_diterbitkan',
    'id_eksportir', 'nomor_eksportir_terdaftar', 'tanggal_berlaku_eksportir_terdaftar'],
  'penanggung-jawab': ['nama', 'nik', 'nomor_telepon'],
  'operator-pelaksana': ['nama_perusahaan_agen', 'status_perusahaan', 'nama', 'email', 'nomor_telepon'],
  'kontak-keuangan': ['nama', 'email', 'nomor_telepon'],
};

router.get('/', async (req, res) => {
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });

  const [general] = await pool.query('SELECT * FROM company_general_info WHERE customer_id = ?', [customerId]);
  const [pj] = await pool.query('SELECT * FROM company_penanggung_jawab WHERE customer_id = ?', [customerId]);
  const [op] = await pool.query('SELECT * FROM company_operator_pelaksana WHERE customer_id = ?', [customerId]);
  const [kk] = await pool.query('SELECT * FROM company_kontak_keuangan WHERE customer_id = ?', [customerId]);
  res.json({
    general: general[0] || {},
    'penanggung-jawab': pj[0] || {},
    'operator-pelaksana': op[0] || {},
    'kontak-keuangan': kk[0] || {},
  });
});

router.put('/:section', requireCustomerWrite, async (req, res) => {
  const { section } = req.params;
  const table = TABLES[section];
  const cols = COLUMNS[section];
  if (!table) return res.status(404).json({ error: 'unknown section' });

  const customerId = req.user.customerId;
  const values = cols.map(c => (req.body[c] !== undefined ? req.body[c] : null));
  const assignments = cols.map(c => `${c} = VALUES(${c})`).join(', ');
  const sql = `INSERT INTO ${table} (customer_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})
               ON DUPLICATE KEY UPDATE ${assignments}`;

  await pool.query(sql, [customerId, ...values]);
  res.json({ ok: true });
});

module.exports = router;
