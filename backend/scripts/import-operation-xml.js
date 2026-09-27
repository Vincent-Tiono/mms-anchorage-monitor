// Parses an Excel "SpreadsheetML" (.xml) export of the Operation table and
// inserts each vessel-activity record into the `operation` table.
//
// Usage:
//   node scripts/import-operation-xml.js /path/to/file.xml                                    (dry run — prints parsed rows, no DB writes)
//   node scripts/import-operation-xml.js /path/to/file.xml --commit --customer=<customer_id>   (inserts into DB, scoped to that Shipper)

const fs = require('fs');
const path = require('path');
const { XMLParser } = require('fast-xml-parser');

const OP_MONTHS_ID = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];

function toArray(v) {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

function cellValue(cell) {
  const data = cell.Data;
  if (data === undefined || data === null) return undefined;
  if (typeof data === 'object') return data['#text'];
  return data;
}

function rowColumns(row) {
  const cells = toArray(row.Cell);
  const cols = {};
  let col = 0;
  for (const cell of cells) {
    const index = cell.Index !== undefined ? parseInt(cell.Index, 10) : col + 1;
    col = index;
    const value = cellValue(cell);
    if (value !== undefined) cols[col] = value;
    const span = 1 + (cell.MergeAcross !== undefined ? parseInt(cell.MergeAcross, 10) : 0);
    col += span - 1;
  }
  return cols;
}

function toMysqlDatetime(isoDateTime) {
  if (!isoDateTime) return null;
  return isoDateTime.replace('T', ' ').replace(/\.\d+$/, '');
}

function bulanFromDate(isoDateTime) {
  if (!isoDateTime) return '';
  const m = parseInt(isoDateTime.slice(5, 7), 10);
  return OP_MONTHS_ID[m - 1] || '';
}

function parseOperationXml(xmlPath) {
  const xml = fs.readFileSync(xmlPath, 'utf8');
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    removeNSPrefix: true,
    textNodeName: '#text',
    isArray: (name) => ['Row', 'Cell', 'Worksheet'].includes(name),
  });
  const doc = parser.parse(xml);
  const workbook = doc.Workbook;
  const worksheet = toArray(workbook.Worksheet)[0];
  const rows = toArray(worksheet.Table.Row);

  const records = [];
  let pending = null;

  // First two rows are the two-line header; skip them.
  for (let i = 2; i < rows.length; i++) {
    const cols = rowColumns(rows[i]);
    if (Object.keys(cols).length === 0) continue; // purely decorative row

    if (cols[1] !== undefined) {
      // primary row: NO present -> starts a new record
      if (pending) records.push(pending);
      pending = {
        namaKapalTugboat: (cols[2] || '').toString().trim(),
        gtTugboat: cols[3] !== undefined ? String(cols[3]) : '',
        namaKapalBarge: '',
        gtBarge: '',
        bendera: (cols[4] || '').toString().trim(),
        datangTanggal: cols[6],
        datangPelabuhanAsal: (cols[7] || '').toString().trim(),
        berangkatTanggal: cols[8],
        berangkatPelabuhanTujuan: (cols[9] || '').toString().trim(),
        motherVessel: (cols[10] || '').toString().trim(),
        bongkar: cols[11] !== undefined ? String(cols[11]) : '',
        muat: cols[12] !== undefined ? String(cols[12]) : '',
        jenisBarang: (cols[13] || '').toString().trim(),
        pemilikAgentKapal: (cols[14] || '').toString().trim(),
        keterangan: (cols[15] || '').toString().trim(),
      };
    } else if (pending && (cols[2] !== undefined || cols[3] !== undefined)) {
      // continuation row: barge name/GT
      pending.namaKapalBarge = (cols[2] || '').toString().trim();
      pending.gtBarge = cols[3] !== undefined ? String(cols[3]) : '';
    }
  }
  if (pending) records.push(pending);

  return records.map(r => ({
    ...r,
    bulan: bulanFromDate(r.datangTanggal),
    datangTanggal: toMysqlDatetime(r.datangTanggal),
    berangkatTanggal: toMysqlDatetime(r.berangkatTanggal),
  }));
}

async function main() {
  const xmlPath = process.argv[2];
  const commit = process.argv.includes('--commit');
  const customerArg = process.argv.find(a => a.startsWith('--customer='));
  const customerId = customerArg ? parseInt(customerArg.split('=')[1], 10) : null;
  if (!xmlPath) {
    console.error('Usage: node scripts/import-operation-xml.js <file.xml> [--commit --customer=<customer_id>]');
    process.exit(1);
  }
  if (commit && !Number.isInteger(customerId)) {
    console.error('--commit requires --customer=<customer_id> (operation rows are Customer-scoped).');
    process.exit(1);
  }

  const records = parseOperationXml(path.resolve(xmlPath));
  console.log(`Parsed ${records.length} records.`);
  console.log(JSON.stringify(records.slice(0, 3), null, 2));
  console.log(records.length > 3 ? `... (${records.length - 3} more)` : '');

  if (!commit) {
    console.log('\nDry run only — no DB writes. Re-run with --commit to insert.');
    return;
  }

  const pool = require('../db/pool');
  const conn = await pool.getConnection();
  try {
    await conn.query(`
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

    for (const r of records) {
      await conn.query(
        `INSERT INTO operation
          (customer_id, nama_kapal_tugboat, gt_tugboat, nama_kapal_barge, gt_barge, bendera, bulan,
           datang_tanggal, datang_pelabuhan_asal, berangkat_tanggal, berangkat_pelabuhan_tujuan,
           mother_vessel, bongkar, muat, jenis_barang, pemilik_agent_kapal, keterangan)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          customerId, r.namaKapalTugboat, r.gtTugboat, r.namaKapalBarge, r.gtBarge, r.bendera, r.bulan,
          r.datangTanggal, r.datangPelabuhanAsal, r.berangkatTanggal, r.berangkatPelabuhanTujuan,
          r.motherVessel, r.bongkar, r.muat, r.jenisBarang, r.pemilikAgentKapal, r.keterangan,
        ]
      );
    }
    console.log(`Inserted ${records.length} records into operation.`);
  } finally {
    conn.release();
    await pool.end();
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { parseOperationXml };
