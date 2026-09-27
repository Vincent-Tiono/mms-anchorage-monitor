// Seeds demo PEB (export declaration) rows for the Master "Dashboard Ekspor" page.
// Every row is flagged is_demo=1 so it can be wiped without touching real imports.
// Deterministic (seeded PRNG): re-running produces the same data.
//
// Usage:
//   node scripts/seed-dashboard-ekspor-demo.js                    (dry run)
//   node scripts/seed-dashboard-ekspor-demo.js --commit           (wipe old demo rows, insert fresh)
//   node scripts/seed-dashboard-ekspor-demo.js --clean --commit   (wipe only)

const pool = require('../db/pool');

const COMMIT = process.argv.includes('--commit');
const CLEAN_ONLY = process.argv.includes('--clean');
const NO_DATA = 'Tidak Ada Data';

// mulberry32 — small seeded PRNG so the demo data is stable across runs.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20260921);
const pick = arr => arr[Math.floor(rand() * arr.length)];
const weighted = items => {
  const total = items.reduce((s, i) => s + i.w, 0);
  let r = rand() * total;
  for (const i of items) { r -= i.w; if (r <= 0) return i; }
  return items[items.length - 1];
};

// name, jenis izin, weight (share of PEB volume)
const EKSPORTIR = [
  ['SUMBER ALAM PERMATA MAKMUR', NO_DATA, 9], ['SINAR SAWIT SENTOSA', NO_DATA, 9], ['MULTI HARAPAN UTAMA', 'IUPK', 6],
  ['BHARINTO EKATAMA', 'PKP2B', 6], ['MAHAKAM SUMBER JAYA', 'PKP2B', 4], ['BARAMULTI SUKSESSARANA', 'IUP', 4],
  ['SINGLURUS PRATAMA', 'PKP2B', 3], ['MANOOR BULATN LESTARI', 'IUP', 3], ['TRUBAINDO COAL MINING', 'PKP2B', 3],
  ['INDO BARA PRATAMA', 'IUP', 3], ['BORNEO ENERGI NUSANTARA', 'IUP', 3], ['KALTIM PRIMA BATUBARA', 'PKP2B', 3],
  ['KAYAN ENERGY RESOURCES', 'IUP', 2], ['ADARO MINERAL SEJAHTERA', 'PKP2B', 2], ['BUMI SARANA RESOURCES', 'IPP', 2],
  ['TANJUNG BARA COAL', 'IPP', 2], ['GUNUNG SUMBAWA MINING', 'IUPK', 1.5], ['LINTAS BORNEO MINERAL', 'IUP', 1.5],
  ['CAHAYA TIMUR ENERGI', 'IUP', 1.5], ['ANEKA TAMBANG KARYA', 'IUPK', 1], ['MUTIARA KALIMANTAN COAL', 'IUP', 1],
  ['PRIMA SAMUDRA BARA', 'PKP2B', 1], ['NUSA KENCANA COAL', 'IUP', 1], ['RIMBA JAYA MINING', 'IPP', 1],
].map(([name, izin, w]) => ({ name, izin, w }));

// kode HS, satuan, weight
const HS = [
  ['27011900', 'TNE', 10], ['23066090', 'KGM', 6], ['27011290', 'TNE', 5], ['27021000', 'TNE', 3], ['27011210', 'TNE', 2.5],
  ['27011100', 'TNE', 2], ['27012000', 'TNE', 1.5], ['27040010', 'TNE', 1], ['15119000', 'KGM', 2], ['26011100', 'TNE', 1],
  ['27101944', 'MTQ', 1],
].map(([code, satuan, w]) => ({ code, satuan, w }));

// negara, weight
const NEGARA = [
  ['China', 10], ['India', 8], ['Jepang', 4], ['Bangladesh', 3], ['Viet Nam', 3], ['Philippines', 2.5],
  ['Malaysia', 2.5], ['Taiwan', 2], ['Thailand', 2], ['Korea Selatan', 2], ['Pakistan', 1], ['Sri Lanka', 0.5],
].map(([n, w]) => ({ n, w }));

const PENERIMA = [
  ['TIANJIN HAIHE AGRICULTURAL', 6], ['ADANI ENTERPRISES LIMITED', 5], ['SHANDONG HEZE SANYI BIO', 4],
  ['TNB FUEL SERVICES SDN. BHD.', 3], ['BANGLADESH-CHINA POWER CO', 3], ['AGARWAL COAL CORPORATION', 3],
  ['SHANGQIU BYING BIOTECH', 2], ['MARUBENI CORPORATION', 2], ['JSW STEEL LIMITED', 2], ['FORMOSA PLASTICS CORP', 1.5],
  ['VIETNAM ELECTRICITY EVN', 1.5], ['KOREA SOUTH-EAST POWER', 1.5], ['PT LUZON POWER HOLDINGS', 1], ['SIAM CEMENT PUBLIC', 1],
].map(([n, w]) => ({ n, w }));

// Nilai kalori ARB, weight — coal HS lines carry a calorie grade; others "Tidak Ada Data".
const KALORI = [[NO_DATA, 14], ['4.200,00', 5], ['4.100,00', 4], ['5.700,00', 3], ['3.400,00', 2.5], ['5.000,00', 2], ['6.100,00', 1.5]]
  .map(([n, w]) => ({ n, w }));

const PPJK = [['-', 40], ['SEGARA HUTAMA KARYA EXIM', 7], ['PERUSAHAAN JASA EKSPOR IMPOR', 6], ['GREEN EMERALD CARGOTAMA', 5],
  ['SINAR BINTANG MATAHARI', 3], ['PT. DEWI & BADENOCH UTAMA', 2], ['BAHARI LINTAS NUSANTARA', 2], ['KARYA LOGISTIK PRIMA', 1.5]]
  .map(([n, w]) => ({ n, w }));

const pad = (n, w = 2) => String(n).padStart(w, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function generate() {
  const rows = [];
  const start = new Date(2025, 0, 1);
  const end = new Date(); end.setDate(end.getDate() - 1);
  let seq = 0;
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0) continue; // no declarations on Sundays
    const monthIdx = (d.getFullYear() - 2025) * 12 + d.getMonth();
    // Gentle seasonal wave + slow growth so the trend lines aren't flat.
    const wave = 1 + 0.25 * Math.sin(monthIdx / 1.7) + monthIdx * 0.01;
    const perDay = Math.max(1, Math.round((11 * wave) + (rand() * 6 - 3)));
    for (let i = 0; i < perDay; i++) {
      const ek = weighted(EKSPORTIR);
      const hs = weighted(HS);
      const isCoal = hs.code.startsWith('270');
      const tonRaw = hs.satuan === 'TNE' ? 800 + rand() * 9000 : hs.satuan === 'KGM' ? 400000 + rand() * 5000000 : 500 + rand() * 4000;
      const jumlah = Math.round(tonRaw * 1000) / 1000;
      const jumlahTon = hs.satuan === 'TNE' ? jumlah : hs.satuan === 'KGM' ? jumlah / 1000 : jumlah * 0.9;
      const negara = weighted(NEGARA).n;
      seq++;
      rows.push([
        `PEB-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(seq, 5)}`, ymd(d),
        ek.name, ek.izin, hs.code, hs.satuan, jumlah, Math.round(jumlahTon * 1000) / 1000, negara,
        weighted(PENERIMA).n, isCoal ? weighted(KALORI).n : NO_DATA, weighted(PPJK).n,
        Math.round(jumlahTon * (isCoal ? 1 : 0.4) * (10 + rand() * 60) * 1000), 1,
      ]);
    }
  }
  return rows;
}

async function main() {
  const rows = CLEAN_ONLY ? [] : generate();
  console.log(`${COMMIT ? 'COMMIT' : 'DRY RUN'}: ${CLEAN_ONLY ? 'wipe demo rows only' : `${rows.length} demo PEB rows`}`);
  if (!COMMIT) { await pool.end(); return; }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS peb_declarations (
      id INT PRIMARY KEY AUTO_INCREMENT,
      peb_number VARCHAR(32) NOT NULL,
      tanggal_peb DATE NOT NULL,
      nama_eksportir VARCHAR(255) NOT NULL,
      jenis_izin VARCHAR(32) NOT NULL,
      kode_hs VARCHAR(16) NOT NULL,
      satuan VARCHAR(8) NOT NULL,
      jumlah DECIMAL(16,3) NOT NULL,
      jumlah_ton DECIMAL(16,3) NOT NULL,
      negara_tujuan VARCHAR(100) NOT NULL,
      nama_penerima VARCHAR(255) NOT NULL,
      kalori_arb VARCHAR(32) NOT NULL,
      nama_ppjk VARCHAR(255) NOT NULL,
      bea_keluar DECIMAL(18,2) NOT NULL DEFAULT 0,
      is_demo TINYINT(1) NOT NULL DEFAULT 0,
      UNIQUE KEY uniq_peb_number (peb_number),
      KEY idx_peb_tanggal (tanggal_peb),
      KEY idx_peb_eksportir (nama_eksportir),
      KEY idx_peb_hs (kode_hs)
    ) ENGINE=InnoDB
  `);
  const [del] = await pool.query('DELETE FROM peb_declarations WHERE is_demo = 1');
  console.log(`wiped ${del.affectedRows} old demo rows`);
  for (let i = 0; i < rows.length; i += 500) {
    await pool.query(
      `INSERT INTO peb_declarations (peb_number, tanggal_peb, nama_eksportir, jenis_izin, kode_hs, satuan, jumlah,
         jumlah_ton, negara_tujuan, nama_penerima, kalori_arb, nama_ppjk, bea_keluar, is_demo) VALUES ?`,
      [rows.slice(i, i + 500)]
    );
  }
  console.log(`inserted ${rows.length} rows`);
  await pool.end();
}

main().catch(err => { console.error(err); process.exit(1); });
