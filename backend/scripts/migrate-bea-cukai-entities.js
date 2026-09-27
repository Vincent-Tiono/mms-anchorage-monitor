// One-time, idempotent migration: promotes Form 3D and Barge from JSON array
// entries on booking_orders.review into first-class tables, and adds DATETIME
// mirrors of Booking Order's dd-MM-yyyy string date columns.
// See docs/adr/0009-form3d-barge-as-real-entities-with-datetime-columns.md
//
// Usage:
//   node scripts/migrate-bea-cukai-entities.js            (dry run — prints planned steps only)
//   node scripts/migrate-bea-cukai-entities.js --commit    (applies them)

const pool = require('../db/pool');
const { parseIndoDateTime } = require('../lib/dateFormat');

const COMMIT = process.argv.includes('--commit');

async function tableExists(table) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  );
  return rows[0].n > 0;
}

async function columnExists(table, column) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows[0].n > 0;
}

function asJson(v) {
  if (v == null) return v;
  return typeof v === 'string' ? JSON.parse(v) : v;
}

const steps = [];
function step(description, fn) {
  steps.push({ description, fn });
}

// bc_status is shared by form_3d and barges — Customs decides the Mother Vessel's
// Form 3D and each barge group separately (see ADR-0009), but both walk the same
// Konfirmasi/Teliti/Penelitian Kembali → Disetujui/Ditolak research-state lifecycle.
const BC_STATUS_ENUM = `ENUM('PROSES_PENELITIAN','KONFIRMASI','PENELITIAN_KEMBALI','DISETUJUI','DITOLAK') NOT NULL DEFAULT 'PROSES_PENELITIAN'`;

step('CREATE TABLE form_3d', async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS form_3d (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      booking_order_id INT NOT NULL,
      form_3d_number VARCHAR(64) NOT NULL,
      stored_filename VARCHAR(255) NULL,
      original_filename VARCHAR(255) NULL,
      submitted_at DATETIME NULL,
      bc_status ${BC_STATUS_ENUM},
      decided_by_user_id INT NULL,
      decided_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_form_3d_number (form_3d_number),
      CONSTRAINT fk_form_3d_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
      CONSTRAINT fk_form_3d_booking_order FOREIGN KEY (booking_order_id) REFERENCES booking_orders(id),
      CONSTRAINT fk_form_3d_decided_by FOREIGN KEY (decided_by_user_id) REFERENCES users(id)
    ) ENGINE=InnoDB
  `);
});

step('CREATE TABLE barges', async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS barges (
      id INT PRIMARY KEY AUTO_INCREMENT,
      customer_id INT NOT NULL,
      booking_order_id INT NOT NULL,
      form_3d_id INT NULL,
      nama_tongkang VARCHAR(255) NULL,
      nama_tug_boat VARCHAR(255) NULL,
      voyage_number VARCHAR(100) NULL,
      jumlah_muatan_tongkang DECIMAL(14,3) NULL,
      dokumen_skab VARCHAR(255) NULL,
      dokumen_lhv VARCHAR(255) NULL,
      asal_jetty VARCHAR(255) NULL,
      surat_pernyataan VARCHAR(255) NULL,
      departure_time DATETIME NULL,
      eta DATETIME NULL,
      bc_status ${BC_STATUS_ENUM},
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_barges_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
      CONSTRAINT fk_barges_booking_order FOREIGN KEY (booking_order_id) REFERENCES booking_orders(id),
      CONSTRAINT fk_barges_form_3d FOREIGN KEY (form_3d_id) REFERENCES form_3d(id)
    ) ENGINE=InnoDB
  `);
});

// eta_dt/etd_dt mirror booking_orders.eta and detail.etd, which are always
// populated on a submitted order. masuk_kp_at/mulai_muat_at/selesai_muat_at have
// no legacy source at all — Kawasan Pabean entry and loading start/end were never
// tracked anywhere before the Bea Cukai module — so they're added NULL and left for
// that module's own write path to populate later.
const NEW_BO_DATETIME_COLUMNS = ['eta_dt', 'etd_dt', 'masuk_kp_at', 'mulai_muat_at', 'selesai_muat_at'];

step('booking_orders: add eta_dt, etd_dt, masuk_kp_at, mulai_muat_at, selesai_muat_at columns', async () => {
  for (const col of NEW_BO_DATETIME_COLUMNS) {
    if (!(await columnExists('booking_orders', col))) {
      await pool.query(`ALTER TABLE booking_orders ADD COLUMN ${col} DATETIME NULL`);
    }
  }
});

step('booking_orders: backfill eta_dt/etd_dt from the eta/detail.etd strings', async () => {
  const [rows] = await pool.query('SELECT id, eta, detail, eta_dt, etd_dt FROM booking_orders');
  for (const r of rows) {
    if (r.eta_dt != null && r.etd_dt != null) continue; // already backfilled
    const detail = asJson(r.detail) || {};
    const etaDt = r.eta_dt != null ? undefined : parseIndoDateTime(r.eta || '');
    const etdDt = r.etd_dt != null ? undefined : parseIndoDateTime(detail.etd || '');
    if (etaDt === undefined && etdDt === undefined) continue;
    const sets = [];
    const params = [];
    if (etaDt !== undefined) { sets.push('eta_dt = ?'); params.push(etaDt); }
    if (etdDt !== undefined) { sets.push('etd_dt = ?'); params.push(etdDt); }
    params.push(r.id);
    await pool.query(`UPDATE booking_orders SET ${sets.join(', ')} WHERE id = ?`, params);
  }
});

// Order-level review.form3DDecidedBy/form3DDecidedAt (ADR-0006) cascades to every
// attached Form 3D row when approved — same cascade this backfill mirrors per row.
step('backfill form_3d from review.form3Ds[]', async () => {
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM form_3d');
  if (n > 0) return; // already backfilled
  const [orders] = await pool.query('SELECT id, customer_id, review, created_at FROM booking_orders');
  for (const o of orders) {
    const review = asJson(o.review) || {};
    const f3ds = Array.isArray(review.form3Ds) ? review.form3Ds : [];
    const decidedBy = review.form3DDecidedBy?.id || null;
    const decidedAt = review.form3DDecidedAt ? new Date(review.form3DDecidedAt) : null;
    for (const f of f3ds) {
      const formNumber = (f.value || '').trim();
      if (!formNumber) continue; // no DP number, nothing to key the new unique column on
      const approved = f.valid === 'Valid';
      try {
        await pool.query(
          `INSERT INTO form_3d
            (customer_id, booking_order_id, form_3d_number, stored_filename, original_filename,
             submitted_at, bc_status, decided_by_user_id, decided_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            o.customer_id, o.id, formNumber, f.storedFilename || null, f.fileName || null,
            o.created_at, approved ? 'DISETUJUI' : 'PROSES_PENELITIAN',
            approved ? decidedBy : null, approved ? decidedAt : null,
          ]
        );
      } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
          console.warn(`  ! skipped duplicate form_3d_number "${formNumber}" (booking_order_id=${o.id}) — form_3d_number must be globally unique`);
          continue;
        }
        throw err;
      }
    }
  }
});

// nama_tongkang/nama_tug_boat/jumlah_muatan_tongkang/departure_time/eta/dokumen_lhv
// come from the old barge object; voyage_number/dokumen_skab/asal_jetty/
// surat_pernyataan have no source and stay NULL (see ADR-0009). form_3d_id also
// stays NULL: review.barges[] and review.form3Ds[] are sibling arrays with no
// cross-reference in the old data, so a barge can't be reliably linked to "its"
// Form 3D — that link is made going forward by the Bea Cukai module itself.
step('backfill barges from review.barges[]', async () => {
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM barges');
  if (n > 0) return; // already backfilled
  const [orders] = await pool.query('SELECT id, customer_id, review FROM booking_orders');
  for (const o of orders) {
    const review = asJson(o.review) || {};
    const barges = Array.isArray(review.barges) ? review.barges : [];
    for (const b of barges) {
      await pool.query(
        `INSERT INTO barges
          (customer_id, booking_order_id, nama_tongkang, nama_tug_boat, jumlah_muatan_tongkang,
           dokumen_lhv, departure_time, eta, bc_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PROSES_PENELITIAN')`,
        [
          o.customer_id, o.id, b.barge || null, b.tug || null, Number(b.plan) || null,
          b.lhvStoredFilename || null, parseIndoDateTime(b.date || ''), parseIndoDateTime(b.eta || ''),
        ]
      );
    }
  }
});

async function main() {
  console.log(COMMIT ? 'Applying Bea Cukai entities migration...' : 'DRY RUN — pass --commit to apply. Planned steps:');
  for (const { description, fn } of steps) {
    console.log(`- ${description}`);
    if (COMMIT) await fn();
  }
  if (COMMIT) console.log('Done.');
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
