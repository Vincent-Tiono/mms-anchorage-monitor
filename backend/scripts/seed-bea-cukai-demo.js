// Seeds realistic-looking demo data for the Bea Cukai Beranda (and Penelitian/Laporan).
// Every row is tagged (booking_orders.book_number 'BK-DEMO-*') so it can be wiped
// without touching real data.
//
// Usage:
//   node scripts/seed-bea-cukai-demo.js                    (dry run)
//   node scripts/seed-bea-cukai-demo.js --commit           (wipe old demo rows, insert fresh)
//   node scripts/seed-bea-cukai-demo.js --clean --commit   (wipe only)

const pool = require('../db/pool');

const COMMIT = process.argv.includes('--commit');
const CLEAN_ONLY = process.argv.includes('--clean');
const CUSTOMER_ID = 3; // MHU
const MASTER_USER_ID = 1;
const TAG = 'BK-DEMO-';

const EXPORTERS = ['PT. Borneo Energi', 'PT. Kaltim Prima', 'PT. Mahakam Coal', 'PT. Kayan Energy', 'PT. Adaro Indonesia'];
const JETTIES = ['PT Mitra Terminal Kaltim Dermaga 2', 'Jetty Muara Berau', 'Jetty Bontang Coal Terminal', 'Jetty Tanjung Redeb', 'Jetty Samarinda Ilir'];
const PBM = 'PT. PERUSAHAAN BONGKAR MUAT PUTRALINTAS MANDIRITAMA';
const TUGS = ['TB. Bahari 01', 'TB. Samudra Jaya', 'TB. Mahakam 3', 'TB. Kaltim Star', 'TB. Nusa Tugas', 'TB. Berau Pratama', 'TB. Sinar Laut', 'TB. Borneo Prima'];

// name, imo, grt, dwt, gear
const VESSELS = [
  ['MV. Pacific Glory', '9876543', '32450', '58200', 'GEAR'],
  ['MV. Ocean Star', '9123456', '29800', '55100', 'GEAR'],
  ['MV. Nusantara 01', '8765432', '27650', '50400', 'GEARLESS'],
  ['MV. Borneo Power', '7654321', '31200', '57000', 'GEAR'],
  ['MV. Summit', '6543210', '28900', '53800', 'GEAR'],
  ['MV. Kalimantan Jaya', '9345678', '30100', '56000', 'GEARLESS'],
  ['MV. Sinar Mahakam', '9456789', '26400', '49500', 'GEAR'],
  ['MV. Global Harmony', '9567890', '33800', '61000', 'GEAR'],
  ['MV. Bintang Samudra', '9678901', '25900', '47200', 'GEAR'],
  ['MV. Equator Spirit', '9789012', '34500', '63500', 'GEAR'],
  ['MV. Mutiara Timur', '9890123', '28100', '52300', 'GEAR'],
  ['MV. Golden Anchor', '9901234', '31700', '57800', 'GEAR'],
  ['MV. Oriental Fortune', '9012345', '29200', '54600', 'GEAR'],
  ['MV. Samudra Nusa', '9112233', '27300', '50900', 'GEAR'],
  ['MV. Harapan Baru', '9223344', '30800', '56700', 'GEAR'],
  ['MV. Cahaya Timur', '9334455', '26800', '49900', 'GEAR'],
  ['MV. Trans Pacific', '9445566', '32900', '59400', 'GEAR'],
  ['MV. Lintas Borneo', '9556677', '28600', '53100', 'GEAR'],
  ['MV. Star Meridian', '9667788', '29500', '54900', 'GEAR'],
  ['MV. Asia Bulker', '9778899', '31900', '58100', 'GEAR'],
  ['MV. Kartika Sejati', '9889900', '30400', '55800', 'GEAR'],
  ['MV. Nusa Bhakti', '9990011', '27900', '51600', 'GEARLESS'],
  ['MV. Berlian Utara', '9101122', '29900', '55300', 'GEAR'],
  ['MV. Pelita Harapan', '9212233', '26100', '48700', 'GEAR'],
  ['MV. Tirta Kencana', '9323344', '32100', '58900', 'GEAR'],
  ['MV. Rajawali Laut', '9434455', '28400', '52700', 'GEARLESS'],
  ['MV. Sumber Rezeki', '9545566', '31000', '56800', 'GEAR'],
];

// stage: pemasukan | masukKp | proses | selesai | done. kp/mulai/selesai are days ago.
const SPECS = [
  // 3 entered Kawasan Pabean, no loading permit yet
  { stage: 'masukKp', kp: 3 }, { stage: 'masukKp', kp: 2 }, { stage: 'masukKp', kp: 1 },
  // 7 loading in progress
  { stage: 'proses', kp: 9, mulai: 6 }, { stage: 'proses', kp: 8, mulai: 5 }, { stage: 'proses', kp: 7, mulai: 5 },
  { stage: 'proses', kp: 7, mulai: 4 }, { stage: 'proses', kp: 6, mulai: 3 }, { stage: 'proses', kp: 5, mulai: 2 },
  { stage: 'proses', kp: 4, mulai: 1 },
  // 5 finished loading, awaiting response
  { stage: 'selesai', kp: 14, mulai: 11, selesai: 3 }, { stage: 'selesai', kp: 13, mulai: 10, selesai: 3 },
  { stage: 'selesai', kp: 13, mulai: 9, selesai: 2 }, { stage: 'selesai', kp: 12, mulai: 8, selesai: 2 },
  { stage: 'selesai', kp: 11, mulai: 7, selesai: 1 },
  // 5 historical, fully approved (Laporan pages)
  ...[0, 1, 2, 3, 4].map(i => ({ stage: 'done', kp: 30 + i * 4, mulai: 27 + i * 4, selesai: 21 + i * 4 })),
  // Penelitian Tab 2 "MV Waiting for Cargo": entered KP, Form 3D approved, no loading yet.
  // barges = cargo has arrived (barges attached), so Izin Muat is ready; the plain masukKp rows above are Menunggu Kargo.
  { stage: 'masukKp', kp: 4, barges: 4 }, { stage: 'masukKp', kp: 2, barges: 3 },
  // Penelitian Tab 1 "Pemasukan Mother Vessel": Form 3D awaiting KP-entry decision.
  { stage: 'pemasukan', kp: 0, status: 'PROSES_PENELITIAN' }, { stage: 'pemasukan', kp: 0, status: 'PROSES_PENELITIAN' },
  { stage: 'pemasukan', kp: 1, status: 'KONFIRMASI' }, { stage: 'pemasukan', kp: 1, status: 'PENELITIAN_KEMBALI' },
  { stage: 'pemasukan', kp: 2, status: 'PROSES_PENELITIAN' },
];

const pad = (n, w = 2) => String(n).padStart(w, '0');
const fmtIndoDate = (d) => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
const daysAgo = (n, h = 8, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(h, m, 0, 0);
  return d;
};

async function wipe() {
  const [orders] = await pool.query('SELECT id FROM booking_orders WHERE book_number LIKE ?', [`${TAG}%`]);
  const ids = orders.map(o => o.id);
  if (!ids.length) return 0;
  const [f3ds] = await pool.query('SELECT id FROM form_3d WHERE booking_order_id IN (?)', [ids]);
  if (f3ds.length) await pool.query('DELETE FROM bc_audit_log WHERE entity_id IN (?) AND entity_type <> ?', [f3ds.map(f => f.id), 'barge']);
  await pool.query('DELETE FROM barges WHERE booking_order_id IN (?)', [ids]);
  await pool.query('DELETE FROM form_3d WHERE booking_order_id IN (?)', [ids]);
  await pool.query('DELETE FROM booking_orders WHERE id IN (?)', [ids]);
  return ids.length;
}

async function insertBarges(boId, f3dId, count, seed, baseDep) {
  for (let i = 0; i < count; i++) {
    const n = seed * 10 + i;
    const dep = new Date(baseDep); dep.setHours(dep.getHours() + i * 3);
    const eta = new Date(dep); eta.setHours(eta.getHours() + 20 + (n % 12));
    await pool.query(
      `INSERT INTO barges (customer_id, booking_order_id, form_3d_id, nama_tongkang, nama_tug_boat, voyage_number,
         jumlah_muatan_tongkang, asal_jetty, departure_time, eta)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [CUSTOMER_ID, boId, f3dId, `TK. Bahtera ${100 + n}`, TUGS[n % TUGS.length], `V${pad(n, 3)}/${new Date().getFullYear()}`,
        7500 + ((n * 373) % 4500), JETTIES[n % JETTIES.length], dep, eta],
    );
  }
}

async function seed() {
  const wiped = await wipe();
  if (wiped) console.log(`  wiped ${wiped} old demo orders`);
  const now = new Date();
  const yy = now.getFullYear();
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][now.getMonth()];
  let f3dSeq = 0;
  const f3dNumber = () => `${pad(++f3dSeq, 3)}/FD/${roman}/${yy}`;

  for (let i = 0; i < SPECS.length; i++) {
    const s = SPECS[i];
    const [name, imo, grt, dwt, gear] = VESSELS[i];
    const exporter = EXPORTERS[i % EXPORTERS.length];
    const kp = daysAgo(s.kp, 6 + (i % 5), (i * 7) % 60);
    const mulai = s.mulai != null ? daysAgo(s.mulai, 7 + (i % 4), (i * 11) % 60) : null;
    const selesai = s.selesai != null ? daysAgo(s.selesai, 13 + (i % 5), (i * 13) % 60) : null;
    const eta = new Date(kp); eta.setHours(eta.getHours() - 6);
    const etd = new Date(selesai || mulai || kp); etd.setDate(etd.getDate() + (selesai ? 1 : 6));
    const bookNumber = `${TAG}${yy}${pad(now.getMonth() + 1)}-${pad(i + 1, 3)}`;
    const detail = {
      eta: fmtIndoDate(eta), etd: fmtIndoDate(etd), agent: 'PT. WAHYU LANGGENG', buyer: exporter, vessel: name,
      shipper: exporter, surveyor: 'PT. SUCOFINDO', vesselGrt: grt, vesselLoa: '190', bookNumber,
      payloadType: 'Batu Bara', scopeOfWork: 'LOADING', stowagePlan: String(45000 + i * 850),
      loadingPoint: JETTIES[i % JETTIES.length], shippingType: 'EKSPOR', vesselCategory: gear,
      destinationPort: ['Bangladesh', 'India', 'Vietnam', 'Filipina', 'Tiongkok'][i % 5],
      destinationNation: 'Luar Negeri', loadingDuration: '5',
    };
    const review = { partner: { pbm: PBM, craneType: 'Floating Loading Facility', floatingCrane: 'PT Pelayaran Sinar Shipping Indonesia' }, vesselType: gear === 'GEAR' ? 'Gear' : 'Gearless' };

    await pool.query(
      `INSERT IGNORE INTO booking_order_vessels (customer_id, nama_kapal, grt, flag, kode_imo, dwt, call_sign)
       VALUES (?,?,?,?,?,?,?)`,
      [CUSTOMER_ID, name, grt, ['Panama', 'Liberia', 'Singapore', 'Marshall Islands'][i % 4], imo, dwt, `9V${pad(1000 + i * 17, 4)}`],
    );
    const [ins] = await pool.query(
      `INSERT INTO booking_orders
        (customer_id, book_number, status, shipping_type, vessel, vessel_type, pbm, eta, detail, review,
         eta_dt, etd_dt, masuk_kp_at, mulai_muat_at, selesai_muat_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [CUSTOMER_ID, bookNumber, 'APPROVED', 'EKSPOR', name, gear === 'GEAR' ? 'Gear' : 'Gearless', PBM, fmtIndoDate(eta),
        JSON.stringify(detail), JSON.stringify(review), eta, etd, s.stage === 'pemasukan' ? null : kp, mulai, selesai, daysAgo(s.kp + 5)],
    );
    const boId = ins.insertId;

    if (s.stage === 'pemasukan') {
      await pool.query(
        `INSERT INTO form_3d (customer_id, booking_order_id, form_3d_number, submitted_at, bc_status) VALUES (?,?,?,?,?)`,
        [CUSTOMER_ID, boId, f3dNumber(), daysAgo(s.kp, 9 + (i % 6), (i * 9) % 60), s.status],
      );
      continue;
    }
    if (s.stage === 'masukKp') {
      const sub = new Date(kp); sub.setDate(sub.getDate() - 1);
      const [f] = await pool.query(
        `INSERT INTO form_3d (customer_id, booking_order_id, form_3d_number, submitted_at, bc_status, decided_by_user_id, decided_at)
         VALUES (?,?,?,?,?,?,?)`,
        [CUSTOMER_ID, boId, f3dNumber(), sub, 'DISETUJUI', MASTER_USER_ID, kp],
      );
      if (s.barges) await insertBarges(boId, f.insertId, s.barges, 70 + i, kp);
      continue;
    }

    const submitted = new Date(mulai); submitted.setDate(submitted.getDate() - 1);
    const dep = new Date(mulai); dep.setHours(dep.getHours() - 30);

    if (s.stage === 'selesai') {
      // Beranda "butuh respon" counts bc_status = PROSES_PENELITIAN on a finished-loading order.
      const muatStatus = i === 13 ? 'KONFIRMASI' : 'PROSES_PENELITIAN';
      await pool.query(
        `INSERT INTO form_3d (customer_id, booking_order_id, form_3d_number, submitted_at, bc_status, bc_muat_status)
         VALUES (?,?,?,?,?,?)`,
        [CUSTOMER_ID, boId, f3dNumber(), submitted, 'PROSES_PENELITIAN', muatStatus],
      );
      continue;
    }

    const approvedAt = new Date(submitted); approvedAt.setHours(approvedAt.getHours() + 6);
    const done = s.stage === 'done';
    const [f] = await pool.query(
      `INSERT INTO form_3d (customer_id, booking_order_id, form_3d_number, submitted_at, bc_status, decided_by_user_id, decided_at,
         bc_muat_status, muat_decided_by_user_id, muat_decided_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [CUSTOMER_ID, boId, f3dNumber(), submitted, 'DISETUJUI', MASTER_USER_ID, approvedAt,
        done ? 'DISETUJUI' : null, done ? MASTER_USER_ID : null, done ? new Date(selesai.getTime() + 20 * 36e5) : null],
    );
    await insertBarges(boId, f[0] ? f[0].insertId : f.insertId, 3 + (i % 3), i + 1, dep);
  }
  const [[{ n }]] = await pool.query('SELECT COUNT(*) n FROM booking_orders WHERE book_number LIKE ?', [`${TAG}%`]);
  console.log(`  inserted ${n} demo orders`);
}

(async () => {
  console.log(COMMIT ? 'Seeding Bea Cukai demo data...' : 'DRY RUN — pass --commit to apply.');
  if (COMMIT) {
    if (CLEAN_ONLY) console.log(`  wiped ${await wipe()} demo orders`);
    else await seed();
  }
  await pool.end();
})().catch(err => { console.error(err); process.exit(1); });
