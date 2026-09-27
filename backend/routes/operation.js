const express = require('express');
const pool = require('../db/pool');
const { resolveCustomerId, requireCustomerWrite } = require('../middleware/auth');

const router = express.Router();

const OP_MONTHS_ID = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
const OP_MONTHS_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDate(v) {
  if (!v) return '';
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d.getTime())) return '';
  return `${pad2(d.getDate())}/${OP_MONTHS_ABBR[d.getMonth()]}/${String(d.getFullYear()).slice(-2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function bulanFromIsoLocal(isoLocal) {
  if (!isoLocal) return '';
  const m = parseInt(isoLocal.slice(5, 7), 10);
  return OP_MONTHS_ID[m - 1] || '';
}

function toMysqlDatetime(isoLocal) {
  if (!isoLocal) return null;
  return isoLocal.replace('T', ' ');
}

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS operation (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      nama_kapal_tugboat VARCHAR(255),
      gt_tugboat VARCHAR(50),
      nama_kapal_barge VARCHAR(255),
      gt_barge VARCHAR(50),
      bendera VARCHAR(100),
      bulan VARCHAR(20),
      datang_tanggal DATETIME,
      datang_pelabuhan_asal VARCHAR(255),
      berangkat_tanggal DATETIME,
      berangkat_pelabuhan_tujuan VARCHAR(255),
      mother_vessel VARCHAR(255),
      bongkar VARCHAR(50),
      muat VARCHAR(50),
      jenis_barang VARCHAR(255),
      pemilik_agent_kapal VARCHAR(255),
      keterangan TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);
}
const ready = ensureTable();

function rowToApi(r) {
  return {
    id: r.id,
    namaKapalTugboat: r.nama_kapal_tugboat,
    gtTugboat: r.gt_tugboat,
    namaKapalBarge: r.nama_kapal_barge,
    gtBarge: r.gt_barge,
    bendera: r.bendera,
    bulan: r.bulan,
    datangTanggal: formatDate(r.datang_tanggal),
    datangPelabuhanAsal: r.datang_pelabuhan_asal,
    berangkatTanggal: formatDate(r.berangkat_tanggal),
    berangkatPelabuhanTujuan: r.berangkat_pelabuhan_tujuan,
    motherVessel: r.mother_vessel,
    bongkar: r.bongkar,
    muat: r.muat,
    jenisBarang: r.jenis_barang,
    pemilikAgentKapal: r.pemilik_agent_kapal,
    keterangan: r.keterangan,
  };
}

router.get('/', async (req, res) => {
  await ready;
  const customerId = resolveCustomerId(req);
  if (!customerId) return res.status(400).json({ error: 'customerId required' });
  const [rows] = await pool.query('SELECT * FROM operation WHERE customer_id = ? ORDER BY id', [customerId]);
  res.json(rows.map(rowToApi));
});

router.post('/', requireCustomerWrite, async (req, res) => {
  await ready;
  const b = req.body || {};
  const namaKapalTugboat = (b.namaKapalTugboat || '').trim();
  const namaKapalBarge = (b.namaKapalBarge || '').trim();
  if (!namaKapalTugboat || !namaKapalBarge) {
    return res.status(400).json({ error: 'Nama Kapal Tugboat dan Barge wajib diisi.' });
  }

  await pool.query(
    `INSERT INTO operation
      (customer_id, nama_kapal_tugboat, gt_tugboat, nama_kapal_barge, gt_barge, bendera, bulan,
       datang_tanggal, datang_pelabuhan_asal, berangkat_tanggal, berangkat_pelabuhan_tujuan,
       mother_vessel, bongkar, muat, jenis_barang, pemilik_agent_kapal, keterangan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user.customerId,
      namaKapalTugboat,
      (b.gtTugboat || '').trim(),
      namaKapalBarge,
      (b.gtBarge || '').trim(),
      (b.bendera || '').trim(),
      bulanFromIsoLocal(b.datangTanggal),
      toMysqlDatetime(b.datangTanggal),
      (b.datangPelabuhanAsal || '').trim(),
      toMysqlDatetime(b.berangkatTanggal),
      (b.berangkatPelabuhanTujuan || '').trim(),
      (b.motherVessel || '').trim(),
      (b.bongkar || '').trim(),
      (b.muat || '').trim(),
      (b.jenisBarang || '').trim(),
      (b.pemilikAgentKapal || '').trim(),
      (b.keterangan || '').trim(),
    ]
  );
  res.status(201).json({ ok: true });
});

module.exports = router;
