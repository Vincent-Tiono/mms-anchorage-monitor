const express = require('express');
const pool = require('../db/pool');
const { resolveCustomerId, requireCustomerWrite } = require('../middleware/auth');

const router = express.Router();

const VS_MONTHS_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDate(v) {
  if (!v) return '';
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d.getTime())) return '';
  return `${pad2(d.getDate())}/${VS_MONTHS_ABBR[d.getMonth()]}/${String(d.getFullYear()).slice(-2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function toMysqlDatetime(isoLocal) {
  if (!isoLocal) return null;
  return isoLocal.replace('T', ' ');
}

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vessel_scheduler (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      nama_vessel VARCHAR(255),
      bendera VARCHAR(100),
      quantity VARCHAR(50),
      laycan_start DATETIME,
      laycan_end DATETIME,
      tipe_vessel VARCHAR(100),
      blending VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);
}
const ready = ensureTable();

function rowToApi(r) {
  return {
    id: r.id,
    namaVessel: r.nama_vessel,
    bendera: r.bendera,
    quantity: r.quantity,
    laycanStart: formatDate(r.laycan_start),
    laycanEnd: formatDate(r.laycan_end),
    tipeVessel: r.tipe_vessel,
    blending: r.blending,
  };
}

router.get('/', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM vessel_scheduler WHERE customer_id = ? ORDER BY id', [customerId]);
  res.json(rows.map(rowToApi));
});

router.post('/', requireCustomerWrite, async (req, res) => {
  await ready;
  const b = req.body || {};
  const namaVessel = (b.namaVessel || '').trim();
  if (!namaVessel) {
    return res.status(400).json({ error: 'Nama Vessel wajib diisi.' });
  }

  await pool.query(
    `INSERT INTO vessel_scheduler
      (customer_id, nama_vessel, bendera, quantity, laycan_start, laycan_end, tipe_vessel, blending)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user.customerId,
      namaVessel,
      (b.bendera || '').trim(),
      (b.quantity || '').trim(),
      toMysqlDatetime(b.laycanStart),
      toMysqlDatetime(b.laycanEnd),
      (b.tipeVessel || '').trim(),
      (b.blending || '').trim(),
    ]
  );
  res.status(201).json({ ok: true });
});

module.exports = router;
