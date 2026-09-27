const express = require('express');
const pool = require('../db/pool');
const { requireMaster, requireMasterSupervisionWrite } = require('../middleware/auth');
const { usiaMasukKP, durasiPemuatan, formatDurationID } = require('../lib/bcMetrics');
const { notify, ready: notificationsReady } = require('../lib/notifications');
const { parsePeriodQuery, spanOverlapsPeriod } = require('../lib/orderPeriod');

const router = express.Router();

router.use(requireMaster);

// form_3d/barges are the Bea Cukai module's own tables (ADR-0009) — this route is
// their first real reader/writer, so it owns ensureTable() for them, same as any
// other route module owns the tables it reads. Idempotent: safe whether or not
// backend/scripts/migrate-bea-cukai-entities.js has already been run.
// booking_orders.masuk_kp_at/mulai_muat_at/selesai_muat_at are assumed already
// present (added by that same migration) — bookingOrder.js already makes this same
// assumption for eta_dt/etd_dt, so this route follows the same precedent rather than
// re-checking columns no other route module re-checks.
const BC_STATUS_ENUM = `ENUM('PROSES_PENELITIAN','KONFIRMASI','PENELITIAN_KEMBALI','DISETUJUI','DITOLAK') NOT NULL DEFAULT 'PROSES_PENELITIAN'`;
// Same five values, nullable — used for bc_muat_status, which has no decision yet
// (NULL) until the loading-completion documents are actually submitted.
const BC_STATUS_ENUM_NULLABLE = `ENUM('PROSES_PENELITIAN','KONFIRMASI','PENELITIAN_KEMBALI','DISETUJUI','DITOLAK') NULL DEFAULT NULL`;

async function ensureTable() {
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

  // Penelitian Tab 4/5 (docs.adr/0011): the loading-completion research walks the same
  // Konfirmasi/Teliti/Penelitian Kembali/Disetujui cycle as the Tab 1 KP-entry decision,
  // but it is a second, later decision on the same form_3d row, not a second write to
  // bc_status — see ADR-0011 for why this needed its own column instead of reusing one.
  await addColumnIfMissing('form_3d', 'bc_muat_status', `${BC_STATUS_ENUM_NULLABLE}`);
  await addColumnIfMissing('form_3d', 'muat_decided_by_user_id', 'INT NULL');
  await addColumnIfMissing('form_3d', 'muat_decided_at', 'DATETIME NULL');
  // Dokumen Pelengkap (SK / SKAB / Time Sheet) — one Unduh button
  // covers all three (Tab 4/5), so they're read/written as a group; Dokumen LS is its
  // own optional field. No upload UI exists yet anywhere for these (they stay NULL,
  // rendering "Belum Submit Dokap") — the shipper-facing upload path is future work.
  await addColumnIfMissing('form_3d', 'dokumen_stowage_plan_stored', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_stowage_plan_original', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_ship_particular_stored', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_ship_particular_original', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_time_sheet_stored', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_time_sheet_original', 'VARCHAR(255) NULL');
  // Dokumen PEB — shipper-uploaded under Booking Order's Dokumen Pelengkap card, below Time Sheet.
  // Deliberately not part of the SK/SKAB/Time Sheet group tab4MuatStatus keys off.
  await addColumnIfMissing('form_3d', 'dokumen_peb_stored', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_peb_original', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_ls_stored', 'VARCHAR(255) NULL');
  await addColumnIfMissing('form_3d', 'dokumen_ls_original', 'VARCHAR(255) NULL');

  // Single audit trail for every Penelitian Aksi (ADR-0008's "known deferral" — with no
  // per-level role split, this log is what makes "which Master user decided this, and
  // when" recoverable if the role matrix is ever un-flattened). entity_type carries which
  // of the separate decisions (KP entry, loading-completion research, plus the izin_muat /
  // selesai_muat actions) this row belongs to, since a Form 3D walks two of them across
  // its lifetime. 'barge' rows are historical only — barge approval was removed (ADR-0017).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bc_audit_log (
      id INT PRIMARY KEY AUTO_INCREMENT,
      entity_type ${AUDIT_ENTITY_ENUM},
      entity_id INT NOT NULL,
      action VARCHAR(40) NOT NULL,
      from_status VARCHAR(40) NULL,
      to_status VARCHAR(40) NOT NULL,
      note TEXT NULL,
      decided_by_user_id INT NOT NULL,
      decided_at DATETIME NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_bc_audit_entity (entity_type, entity_id),
      CONSTRAINT fk_bc_audit_decided_by FOREIGN KEY (decided_by_user_id) REFERENCES users(id)
    ) ENGINE=InnoDB
  `);
  // Izin Muat approval and Selesai Muat (docs/adr/0015) are logged here too — widen
  // the enum on tables created before those two actions existed.
  const [[auditCol]] = await pool.query(
    `SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bc_audit_log' AND COLUMN_NAME = 'entity_type'`
  );
  if (auditCol && !auditCol.t.includes('selesai_muat')) {
    await pool.query(`ALTER TABLE bc_audit_log MODIFY COLUMN entity_type ${AUDIT_ENTITY_ENUM}`);
  }
}
// form_3d_entry / izin_muat / form_3d_muat: entity_id is a form_3d id.
// barge: a barges id. selesai_muat: a booking_orders id (loading ends per vessel).
const AUDIT_ENTITY_ENUM = `ENUM('form_3d_entry','barge','form_3d_muat','izin_muat','selesai_muat') NOT NULL`;
const ready = ensureTable();

async function columnExists(table, column) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return row.n > 0;
}

async function addColumnIfMissing(table, column, ddl) {
  if (await columnExists(table, column)) return;
  await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

// booking_orders.detail is a JSON column; mysql2 may hand it back already parsed
// or as a string depending on driver version — same defensive check bookingOrder.js's
// own asJson() uses.
function asJson(v) {
  if (v == null) return {};
  return typeof v === 'string' ? JSON.parse(v) : v;
}

// Shipper = Eksportir (CONTEXT.md "Shipper"): Nama Eksportir/NPWP come off the
// Shipper's own company profile, falling back to the customers row's name when the
// profile hasn't been filled in. Scalar subqueries rather than a JOIN so a Shipper
// with more than one company_general_info row can't duplicate booking order rows.
// Expects the booking order aliased as `bo`.
const BO_EKSPORTIR_COLS = `
  COALESCE(
    (SELECT NULLIF(cg.nama_pt, '') FROM company_general_info cg WHERE cg.customer_id = bo.customer_id ORDER BY cg.id LIMIT 1),
    (SELECT c.name FROM customers c WHERE c.id = bo.customer_id)
  ) AS eksportir,
  (SELECT NULLIF(cg.npwp, '') FROM company_general_info cg WHERE cg.customer_id = bo.customer_id ORDER BY cg.id LIMIT 1) AS npwp,
  JSON_LENGTH(bo.review, '$.barges') AS rencana_tongkang`;

// Columns sourced from the Shipper's own Booking Order form (ADR-0009's `detail`
// JSON, vessel_type, the planned barge list) and company profile (BO_EKSPORTIR_COLS).
// Anything with no real source — e.g. the Mother Vessel's own voyage number — is
// simply absent and renders "-" (ADR-0014); nothing here or client-side invents a value.
function boCommercialFields(bo) {
  const detail = asJson(bo.detail);
  return {
    eksportir: bo.eksportir || null,
    npwp: bo.npwp || null,
    rencanaTongkang: bo.rencana_tongkang != null ? Number(bo.rencana_tongkang) : null,
    vesselType: bo.vessel_type || null,
    buyer: detail.buyer || null,
    destinationNation: detail.destinationNation || null,
    payloadType: detail.payloadType || null,
    scopeOfWork: detail.scopeOfWork || null,
    stowagePlan: detail.stowagePlan || null,
    etd: bo.etd_dt || detail.etd || null,
  };
}

async function writeAudit({ entityType, entityId, action, fromStatus, toStatus, note, userId }) {
  await pool.query(
    `INSERT INTO bc_audit_log (entity_type, entity_id, action, from_status, to_status, note, decided_by_user_id, decided_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
    [entityType, entityId, action, fromStatus || null, toStatus, note || null, userId]
  );
}

// bc_status values still under research (not yet a terminal Customs decision).
const BC_PENDING_STATUSES = ['PROSES_PENELITIAN', 'KONFIRMASI', 'PENELITIAN_KEMBALI'];

// Pengawasan pipeline entry gate (CONTEXT.md): only an APPROVED Booking Order is in
// the pipeline, a CANCELED one never is, and once the vessel has entered the Kawasan
// Pabean it stays even if the Shipper edits the order back to EDITING. Expects the
// booking order aliased as `bo`.
const BO_IN_PIPELINE = `(bo.status = 'APPROVED' OR (bo.masuk_kp_at IS NOT NULL AND bo.status <> 'CANCELED'))`;

// "MV awaiting approval past a threshold" (requirement C.7/D.4) — no
// background job runner exists in this codebase, so this runs as a check on Beranda
// load instead of a cron: cheap at this scale, and Beranda is the screen every Master
// session opens first. notifyIfNotDuplicate keeps it from re-firing on every reload —
// only one unread 'pengawasan' notification per overdue item is ever live at a time.
const APPROVAL_THRESHOLD_HOURS = 48;

async function notifyIfNotDuplicate({ bookNumber, customerId, marker, message }) {
  await notificationsReady;
  const [[dup]] = await pool.query(
    `SELECT COUNT(*) AS n FROM notifications WHERE category = 'pengawasan' AND book_number = ? AND read_at IS NULL AND message LIKE ?`,
    [bookNumber, `%${marker}%`]
  );
  if (dup.n > 0) return;
  await notify({ audienceRole: 'master', category: 'pengawasan', customerId, bookNumber, message });
}

async function checkApprovalThresholds() {
  const [overdueMv] = await pool.query(
    `SELECT f.form_3d_number, bo.book_number, bo.customer_id
     FROM form_3d f JOIN booking_orders bo ON bo.id = f.booking_order_id
     WHERE f.decided_at IS NULL AND f.bc_status IN ('PROSES_PENELITIAN','KONFIRMASI','PENELITIAN_KEMBALI')
       AND TIMESTAMPDIFF(HOUR, COALESCE(f.submitted_at, f.created_at), NOW()) > ?`,
    [APPROVAL_THRESHOLD_HOURS]
  );
  for (const row of overdueMv) {
    await notifyIfNotDuplicate({
      bookNumber: row.book_number, customerId: row.customer_id,
      marker: `Form 3D ${row.form_3d_number} menunggu persetujuan pemasukan Mother Vessel`,
      message: `Booking Order ${row.book_number}: Form 3D ${row.form_3d_number} menunggu persetujuan pemasukan Mother Vessel lebih dari ${APPROVAL_THRESHOLD_HOURS} jam.`,
    });
  }
}

// Aggregate cross-customer KPIs + list data for the Bea Cukai Beranda (ADR-0008:
// anchorage-wide, no ?customerId= — Customs supervises every Shipper's vessels
// at once). Everything here comes straight off real columns/tables (booking_orders'
// ADR-0009 DATETIME mirrors, form_3d, barges, the Shipper's company profile).
// Fields with no source (estimated start/finish dates) are not shown (ADR-0014).
router.get('/beranda', async (req, res) => {
  // Optional ?from=&to= (yyyy-MM-dd): the Master Beranda period picker. All three cards and
  // both lists follow it — a vessel counts when its ETA~ETD span overlaps the period, the same
  // rule the Daftar Booking "Lihat" link filters by, so the card count matches the list.
  const period = parsePeriodQuery(req.query);
  if (period.error) return res.status(400).json({ error: period.error });
  const overlap = spanOverlapsPeriod(period);
  await ready;
  await checkApprovalThresholds();

  // The three Beranda cards follow the Booking Order's own status, one card per status:
  // REQUESTED (awaiting Master's approval), APPROVED (in loading) and CLEARED_OUTBOUND
  // (Dokumen PEB approved, docs/adr/0018). Form 3D and the Izin Muat / Selesai Muat
  // timestamps stay recorded (Laporan, cycle time) but no longer place a vessel on a card.
  const [[menungguForm3d]] = await pool.query(`
    SELECT COUNT(*) AS n FROM booking_orders bo
    WHERE bo.status = 'REQUESTED' AND ${overlap.sql}
  `, overlap.params);

  const [vesselProsesMuatRows] = await pool.query(`
    SELECT bo.id, bo.book_number, bo.customer_id, bo.status, bo.vessel, bo.vessel_type, bo.detail, bov.kode_imo, bo.mulai_muat_at, bo.selesai_muat_at, ${BO_EKSPORTIR_COLS}
    FROM booking_orders bo
    LEFT JOIN booking_order_vessels bov
      ON bov.customer_id = bo.customer_id AND bov.nama_kapal = bo.vessel
    WHERE bo.status = 'APPROVED' AND ${overlap.sql}
    ORDER BY bo.id ASC
  `, overlap.params);

  const [selesaiMuatRows] = await pool.query(`
    SELECT bo.id, bo.book_number, bo.customer_id, bo.vessel, bo.detail, bov.kode_imo, ${BO_EKSPORTIR_COLS}
    FROM booking_orders bo
    LEFT JOIN booking_order_vessels bov
      ON bov.customer_id = bo.customer_id AND bov.nama_kapal = bo.vessel
    WHERE bo.status = 'CLEARED_OUTBOUND' AND ${overlap.sql}
    ORDER BY bo.id DESC
  `, overlap.params);

  res.json({
    kpi: {
      vesselMenungguForm3d: menungguForm3d.n,
      vesselSedangProsesMuat: vesselProsesMuatRows.length,
      motherVesselSelesaiMuat: selesaiMuatRows.length,
      // Split of the vessels above by the Booking Order's own Gear/Gearless toggle
      // (stored in mixed case, e.g. 'Gear'/'GEAR'); rows with no vessel_type count in neither.
      vesselSedangProsesMuatGeared: vesselProsesMuatRows.filter(r => (r.vessel_type || '').toLowerCase() === 'gear').length,
      vesselSedangProsesMuatGearless: vesselProsesMuatRows.filter(r => (r.vessel_type || '').toLowerCase() === 'gearless').length,
    },
    vesselSedangProsesMuat: vesselProsesMuatRows.map(r => ({
      bookingOrderId: r.id,
      bookNumber: r.book_number,
      customerId: r.customer_id,
      vessel: r.vessel,
      imo: r.kode_imo || null,
      eksportir: r.eksportir || null,
      payloadType: asJson(r.detail).payloadType || null,
      status: r.status,
      mulaiMuatAt: r.mulai_muat_at,
      selesaiMuatAt: r.selesai_muat_at,
    })),
    motherVesselSelesaiMuat: selesaiMuatRows.map(r => ({
      bookingOrderId: r.id,
      bookNumber: r.book_number,
      customerId: r.customer_id,
      vessel: r.vessel,
      imo: r.kode_imo || null,
      eksportir: r.eksportir || null,
      payloadType: asJson(r.detail).payloadType || null,
    })),
  });
});

// ---------------------------------------------------------------------------
// Penelitian — four saved filters over form_3d, all keyed on Form 3D
// number (docs/adr/0011). Each tab is a distinct customs decision:
//   Tab 1 — form_3d.bc_status (KP entry gate)
//   Tab 2 — Tab 1's outcome, plus the Izin Muat approval (sets mulai_muat_at)
//   Tab 4/5 — form_3d.bc_muat_status (loading-completion research gate)
// ---------------------------------------------------------------------------

router.get('/penelitian/tab1', async (req, res) => {
  await ready;
  const [rows] = await pool.query(`
    SELECT f.id AS form3d_id, f.form_3d_number, f.stored_filename, f.original_filename,
           f.bc_status, f.submitted_at,
           bo.id AS booking_order_id, bo.customer_id, bo.book_number, bo.vessel, bo.vessel_type,
           bo.etd_dt, bo.detail, ${BO_EKSPORTIR_COLS}
    FROM form_3d f
    JOIN booking_orders bo ON bo.id = f.booking_order_id
    WHERE ${BO_IN_PIPELINE} AND f.bc_status IN (?) AND bo.masuk_kp_at IS NULL
    ORDER BY f.submitted_at ASC
  `, [BC_PENDING_STATUSES]);
  res.json(rows.map(r => ({
    form3dId: r.form3d_id,
    formNumber: r.form_3d_number,
    storedFilename: r.stored_filename,
    originalFilename: r.original_filename,
    status: r.bc_status,
    submittedAt: r.submitted_at,
    bookingOrderId: r.booking_order_id,
    customerId: r.customer_id,
    bookNumber: r.book_number,
    vessel: r.vessel,
    ...boCommercialFields(r),
  })));
});

// Izin Muat may be approved once this Form 3D (already DISETUJUI in Tab 2) has at
// least one barge attached. Barges themselves need no customs approval (ADR-0017).
function izinMuatKendala({ total_barges }) {
  return total_barges ? 'SIAP_IZIN_MUAT' : 'MENUNGGU_KARGO';
}

router.get('/penelitian/tab2', async (req, res) => {
  await ready;
  const [rows] = await pool.query(`
    SELECT f.id AS form3d_id, f.form_3d_number, f.stored_filename, f.original_filename,
           bo.id AS booking_order_id, bo.customer_id, bo.book_number, bo.vessel, bo.masuk_kp_at,
           (SELECT COUNT(*) FROM barges b WHERE b.form_3d_id = f.id) AS total_barges
    FROM form_3d f
    JOIN booking_orders bo ON bo.id = f.booking_order_id
    WHERE ${BO_IN_PIPELINE} AND f.bc_status = 'DISETUJUI' AND bo.masuk_kp_at IS NOT NULL AND bo.mulai_muat_at IS NULL
    ORDER BY bo.masuk_kp_at ASC
  `);
  res.json(rows.map(r => ({
    form3dId: r.form3d_id,
    formNumber: r.form_3d_number,
    storedFilename: r.stored_filename,
    originalFilename: r.original_filename,
    bookingOrderId: r.booking_order_id,
    customerId: r.customer_id,
    bookNumber: r.book_number,
    vessel: r.vessel,
    masukKpAt: r.masuk_kp_at,
    usiaMasukKP: usiaMasukKP(r.masuk_kp_at),
    // "Menunggu Kargo" (no barge attached to this Form 3D yet) vs SIAP_IZIN_MUAT,
    // the Izin Muat gate (docs/adr/0015, ADR-0017).
    statusKendala: izinMuatKendala(r),
  })));
});

const TAB4_5_SELECT = `
  SELECT f.id AS form3d_id, f.form_3d_number, f.stored_filename, f.original_filename,
         f.bc_muat_status,
         f.dokumen_stowage_plan_stored, f.dokumen_stowage_plan_original,
         f.dokumen_ship_particular_stored, f.dokumen_ship_particular_original,
         f.dokumen_time_sheet_stored, f.dokumen_time_sheet_original,
         f.dokumen_ls_stored, f.dokumen_ls_original,
         bo.id AS booking_order_id, bo.customer_id, bo.book_number, bo.vessel, bo.vessel_type,
         bo.etd_dt, bo.detail, ${BO_EKSPORTIR_COLS},
         bo.mulai_muat_at, bo.selesai_muat_at,
         (SELECT GROUP_CONCAT(DISTINCT nama_tongkang SEPARATOR ', ') FROM barges WHERE form_3d_id = f.id) AS rekap_tongkang,
         (SELECT GROUP_CONCAT(DISTINCT nama_tug_boat SEPARATOR ', ') FROM barges WHERE form_3d_id = f.id) AS rekap_tugboat,
         (SELECT COUNT(*) FROM barges WHERE form_3d_id = f.id) AS jml_tongkang_final,
         (SELECT AVG(jumlah_muatan_tongkang) FROM barges WHERE form_3d_id = f.id) AS jml_muatan_per_tongkang,
         (SELECT SUM(jumlah_muatan_tongkang) FROM barges WHERE form_3d_id = f.id) AS jml_kargo_final,
         (SELECT COUNT(*) FROM bc_audit_log WHERE entity_type = 'form_3d_muat' AND entity_id = f.id) AS muat_audit_count
  FROM form_3d f
  JOIN booking_orders bo ON bo.id = f.booking_order_id
`;

// Status label shown in Tab 4/5's Status column — derived, not stored, because it
// mixes two things no single column can express: whether the shipper has submitted
// the completion documents at all, and (once submitted) where bc_muat_status sits.
// muat_audit_count distinguishes "submitted, nobody has looked yet" from "an officer
// opened Teliti on it" — both render as bc_muat_status = PROSES_PENELITIAN otherwise.
function tab4MuatStatus(r) {
  const hasDokap = !!(r.dokumen_stowage_plan_stored || r.dokumen_ship_particular_stored || r.dokumen_time_sheet_stored);
  if (!hasDokap) return 'BELUM_SUBMIT_DOKAP';
  if (!r.bc_muat_status || r.bc_muat_status === 'PROSES_PENELITIAN') {
    return r.muat_audit_count > 0 ? 'PROSES_PENELITIAN' : 'MENUNGGU_RESPON_PETUGAS';
  }
  return r.bc_muat_status;
}

function tab4RowToApi(r) {
  return {
    form3dId: r.form3d_id,
    formNumber: r.form_3d_number,
    storedFilename: r.stored_filename,
    originalFilename: r.original_filename,
    bookingOrderId: r.booking_order_id,
    customerId: r.customer_id,
    bookNumber: r.book_number,
    vessel: r.vessel,
    ...boCommercialFields(r),
    dokumenPelengkap: {
      stowagePlan: r.dokumen_stowage_plan_stored ? { stored: r.dokumen_stowage_plan_stored, original: r.dokumen_stowage_plan_original } : null,
      shipParticular: r.dokumen_ship_particular_stored ? { stored: r.dokumen_ship_particular_stored, original: r.dokumen_ship_particular_original } : null,
      timeSheet: r.dokumen_time_sheet_stored ? { stored: r.dokumen_time_sheet_stored, original: r.dokumen_time_sheet_original } : null,
    },
    dokumenLs: r.dokumen_ls_stored ? { stored: r.dokumen_ls_stored, original: r.dokumen_ls_original } : null,
    namaTongkangRekap: r.rekap_tongkang,
    namaTugBoatRekap: r.rekap_tugboat,
    jmlTongkangFinal: r.jml_tongkang_final,
    jmlMuatanPerTongkang: r.jml_muatan_per_tongkang != null ? Math.round(Number(r.jml_muatan_per_tongkang)) : null,
    jmlKargoFinal: r.jml_kargo_final,
    mulaiMuatAt: r.mulai_muat_at,
    selesaiMuatAt: r.selesai_muat_at,
    status: tab4MuatStatus(r),
  };
}

router.get('/penelitian/tab4', async (req, res) => {
  await ready;
  const [rows] = await pool.query(`${TAB4_5_SELECT}
    WHERE ${BO_IN_PIPELINE} AND bo.mulai_muat_at IS NOT NULL AND bo.selesai_muat_at IS NULL
    ORDER BY bo.mulai_muat_at ASC
  `);
  res.json(rows.map(tab4RowToApi));
});

router.get('/penelitian/tab5', async (req, res) => {
  await ready;
  const [rows] = await pool.query(`${TAB4_5_SELECT}
    WHERE ${BO_IN_PIPELINE} AND bo.selesai_muat_at IS NOT NULL
    ORDER BY bo.selesai_muat_at DESC
  `);
  // Loading-completion research happens here, after Selesai Muat (docs/adr/0015):
  // each row shows its real research status, and reads "Selesai" only once approved.
  res.json(rows.map(r => ({
    ...tab4RowToApi(r),
    status: r.bc_muat_status === 'DISETUJUI' ? 'SELESAI' : tab4MuatStatus(r),
    durasiPemuatan: durasiPemuatan(r.mulai_muat_at, r.selesai_muat_at),
    durasiPemuatanLabel: formatDurationID(durasiPemuatan(r.mulai_muat_at, r.selesai_muat_at), { capitalize: false }),
  })));
});

// ---------------------------------------------------------------------------
// Laporan — four report exports over a Tanggal Mulai..Tanggal Selesai window of
// whole days (both dates inclusive). Every report filters against a real DATETIME
// column, never the dd-MM-yyyy strings. Read-only (requireMaster,
// same as Beranda/Penelitian's GET routes), available to any Master user —
// the customer's per-level column split (P2-only columns) isn't modeled yet,
// see the TODO on /laporan/ikhtisar below and ADR-0008's known deferral.
// ---------------------------------------------------------------------------

// from/to are calendar dates (YYYY-MM-DD), both inclusive. Day boundaries are the
// server's local zone, the same zone DATETIME values are written and read in, so the
// window is [from 00:00, day-after-to 00:00) — pass it to `>= ? AND < ?`.
function parseWindow(req, res) {
  const parse = v => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
  };
  const f = parse(req.query.from);
  const t = parse(req.query.to);
  if (!f || !t) {
    res.status(400).json({ error: 'from and to (YYYY-MM-DD) are required' });
    return null;
  }
  if (f > t) {
    res.status(400).json({ error: 'from must not be after to' });
    return null;
  }
  return { from: f, to: new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1) };
}

// Report 1 — MV entries in the window, keyed on booking_orders.masuk_kp_at (the
// real Kawasan Pabean entry event, ADR-0009). The form_3d row credited with that
// entry is looked up as "the first DISETUJUI form on this booking order" — the
// entry-decision route only ever writes masuk_kp_at once (guarded IS NULL), so
// that first approval is the one that actually caused this row to appear here.
router.get('/laporan/mv-masuk', async (req, res) => {
  await ready;
  const w = parseWindow(req, res);
  if (!w) return;
  const [rows] = await pool.query(`
    SELECT bo.id AS booking_order_id, bo.customer_id, bo.book_number, bo.vessel, bo.vessel_type,
           bo.etd_dt, bo.detail, bo.masuk_kp_at, ${BO_EKSPORTIR_COLS},
           (SELECT f.form_3d_number FROM form_3d f
            WHERE f.booking_order_id = bo.id AND f.bc_status = 'DISETUJUI'
            ORDER BY f.decided_at ASC LIMIT 1) AS form_3d_number
    FROM booking_orders bo
    WHERE bo.masuk_kp_at >= ? AND bo.masuk_kp_at < ?
    ORDER BY bo.masuk_kp_at ASC
  `, [w.from, w.to]);
  res.json(rows.map(r => ({
    bookingOrderId: r.booking_order_id, customerId: r.customer_id, bookNumber: r.book_number,
    vessel: r.vessel, formNumber: r.form_3d_number, masukKpAt: r.masuk_kp_at,
    ...boCommercialFields(r),
  })));
});

// Report 2 — complete rows from Tab 5 (docs/adr/0011), windowed on
// bo.selesai_muat_at instead of Tab 5's own "everything ever finished" query.
// Same row shape/mapping as tab5 (tab4RowToApi + durasiPemuatan) since this is
// that same dataset, just date-bounded for the report.
router.get('/laporan/mv-selesai', async (req, res) => {
  await ready;
  const w = parseWindow(req, res);
  if (!w) return;
  const [rows] = await pool.query(`${TAB4_5_SELECT}
    WHERE bo.selesai_muat_at >= ? AND bo.selesai_muat_at < ?
    ORDER BY bo.selesai_muat_at ASC
  `, [w.from, w.to]);
  res.json(rows.map(r => ({
    ...tab4RowToApi(r),
    durasiPemuatan: durasiPemuatan(r.mulai_muat_at, r.selesai_muat_at),
    durasiPemuatanLabel: formatDurationID(durasiPemuatan(r.mulai_muat_at, r.selesai_muat_at), { capitalize: false }),
  })));
});

// Report 3 — Ikhtisar Kegiatan Pengawasan Pemuatan. Unlike the other two (one event
// per row), a row here spans Mulai Muat..Selesai Muat, so it counts when that span
// overlaps the window: started before the window end, and either still loading or
// finished on/after the window start. Picks up still-loading (Tab 4) and finished
// (Tab 5) rows in one extract.
// Deliberately a narrow projection, not tab4RowToApi reused: the customer's deck
// (slide 16) shows exactly 8 columns for this report and nothing else.
//
// TODO(bc_level): the deck reserves additional columns on this report for P2 only
// (the commercial/cargo detail already gated nowhere today — e.g. Buyer, NPWP,
// Rencana/Jml Kargo, the fields boCommercialFields already carries elsewhere in
// this file). ADR-0008's known deferral is the reason there's no bc_level column
// to check yet. When that column exists, add those P2-only fields here behind a
// `req.user.bcLevel === 'p2'` filter on the column list — this route's shape is
// deliberately just data + column list so that's a filter change, not a rewrite.
router.get('/laporan/ikhtisar', async (req, res) => {
  await ready;
  const w = parseWindow(req, res);
  if (!w) return;
  const [rows] = await pool.query(`
    SELECT bo.book_number, bo.vessel, bo.vessel_type, bo.mulai_muat_at, bo.selesai_muat_at, ${BO_EKSPORTIR_COLS}
    FROM booking_orders bo
    WHERE bo.mulai_muat_at < ? AND (bo.selesai_muat_at IS NULL OR bo.selesai_muat_at >= ?)
    ORDER BY bo.mulai_muat_at ASC
  `, [w.to, w.from]);
  res.json(rows.map(r => ({
    bookNumber: r.book_number, vessel: r.vessel, vesselType: r.vessel_type, eksportir: r.eksportir || null,
    mulaiMuatAt: r.mulai_muat_at, selesaiMuatAt: r.selesai_muat_at,
  })));
});

// ---------------------------------------------------------------------------
// Ringkasan Umum — scoped-down anchorage dashboard, deliberately built only from
// data PDP owns: booking_orders' real masuk_kp_at/selesai_muat_at events, barges'
// real jumlah_muatan_tongkang, vessel_type, and Booking Order's real
// destinationNation, and the Shipper's company profile for Top Eksportir.
// Jumlah PEB / Bea Keluar / Kode HS / Nama PPJK / Top Penerima are CEISA
// declaration data with no PDP source at all and are not computed here — the
// frontend renders those as a static "Memerlukan Integrasi CEISA" panel instead.
// ---------------------------------------------------------------------------

const RINGKASAN_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function ringkasanParseWindow(req, res) {
  const { from, to } = req.query;
  const f = from ? new Date(from) : null;
  const t = to ? new Date(to) : null;
  if (!f || isNaN(f.getTime()) || !t || isNaN(t.getTime()) || f >= t) {
    res.status(400).json({ error: 'from and to are required and from must be before to' });
    return null;
  }
  return { from: f, to: t };
}

// Previous period of equal length, immediately preceding — what the KPI cards'
// period-over-period delta compares against.
function ringkasanPreviousPeriod({ from, to }) {
  const lengthMs = to.getTime() - from.getTime();
  const prevTo = new Date(from.getTime());
  const prevFrom = new Date(prevTo.getTime() - lengthMs);
  return { from: prevFrom, to: prevTo };
}

function ringkasanDeltaPct(current, previous) {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

async function ringkasanVesselCount({ from, to }) {
  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS n FROM booking_orders WHERE masuk_kp_at BETWEEN ? AND ?`,
    [from, to]
  );
  return row.n;
}

// Tonnage "through the anchorage" is anchored on selesai_muat_at (loading actually
// finished), not on masuk_kp_at — this is cargo that genuinely moved, not a plan
// figure. Matches TAB4_5_SELECT's jml_kargo_final precedent: unfiltered SUM across
// a booking order's barges, no bc_status filter.
async function ringkasanTonnage({ from, to }) {
  const [[row]] = await pool.query(`
    SELECT COALESCE(SUM(b.jumlah_muatan_tongkang), 0) AS tonnage
    FROM booking_orders bo
    JOIN barges b ON b.booking_order_id = bo.id
    WHERE bo.selesai_muat_at >= ? AND bo.selesai_muat_at < ?
  `, [from, to]);
  return Number(row.tonnage) || 0;
}

async function ringkasanAvgCycleHours({ from, to }) {
  const [[row]] = await pool.query(`
    SELECT AVG(TIMESTAMPDIFF(HOUR, masuk_kp_at, selesai_muat_at)) AS avg_hours
    FROM booking_orders
    WHERE selesai_muat_at BETWEEN ? AND ? AND masuk_kp_at IS NOT NULL
  `, [from, to]);
  return row.avg_hours != null ? Number(row.avg_hours) : null;
}

function ringkasanYm(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// 12 monthly buckets ending at the calendar month containing `to`, each paired
// with the same calendar month one year earlier — the "against the previous
// year" comparison the trend lines need. A single 24-month-wide query per metric
// covers both series; bucketing into {current, prevYear} per month happens in JS.
async function ringkasanMonthlyTrend({ to }) {
  const windowEndMonth = new Date(to.getFullYear(), to.getMonth(), 1);
  const windowStartMonth = new Date(to.getFullYear(), to.getMonth() - 11, 1);
  const rangeStart = new Date(windowStartMonth.getFullYear() - 1, windowStartMonth.getMonth(), 1);
  const rangeEndExclusive = new Date(windowEndMonth.getFullYear(), windowEndMonth.getMonth() + 1, 1);

  const [vesselRows] = await pool.query(`
    SELECT DATE_FORMAT(masuk_kp_at, '%Y-%m') AS ym, COUNT(*) AS n
    FROM booking_orders
    WHERE masuk_kp_at >= ? AND masuk_kp_at < ?
    GROUP BY ym
  `, [rangeStart, rangeEndExclusive]);

  // Tonnage sums across a LEFT JOIN to barges safely (each barge row counted
  // once into SUM regardless of how many barges a vessel has). Cycle time is
  // queried separately, one row per booking_order — averaging it over the same
  // barge-joined rows would over-weight vessels with more barges.
  const [tonnageRows] = await pool.query(`
    SELECT DATE_FORMAT(bo.selesai_muat_at, '%Y-%m') AS ym,
           COALESCE(SUM(b.jumlah_muatan_tongkang), 0) AS tonnage
    FROM booking_orders bo
    LEFT JOIN barges b ON b.booking_order_id = bo.id
    WHERE bo.selesai_muat_at >= ? AND bo.selesai_muat_at < ?
    GROUP BY ym
  `, [rangeStart, rangeEndExclusive]);

  const [cycleRows] = await pool.query(`
    SELECT DATE_FORMAT(selesai_muat_at, '%Y-%m') AS ym,
           AVG(TIMESTAMPDIFF(HOUR, masuk_kp_at, selesai_muat_at)) AS avg_hours
    FROM booking_orders
    WHERE selesai_muat_at >= ? AND selesai_muat_at < ? AND masuk_kp_at IS NOT NULL
    GROUP BY ym
  `, [rangeStart, rangeEndExclusive]);

  const vesselMap = Object.fromEntries(vesselRows.map(r => [r.ym, r.n]));
  const tonnageMap = Object.fromEntries(tonnageRows.map(r => [r.ym, Number(r.tonnage) || 0]));
  const cycleMap = Object.fromEntries(cycleRows.map(r => [r.ym, r.avg_hours != null ? Number(r.avg_hours) : null]));

  const buckets = [];
  for (let k = 0; k < 12; k++) {
    const monthDate = new Date(windowStartMonth.getFullYear(), windowStartMonth.getMonth() + k, 1);
    const ym = ringkasanYm(monthDate);
    const prevYm = ringkasanYm(new Date(monthDate.getFullYear() - 1, monthDate.getMonth(), 1));
    buckets.push({
      ym,
      label: `${RINGKASAN_MONTHS_ID[monthDate.getMonth()]} ${monthDate.getFullYear()}`,
      vesselCount: vesselMap[ym] || 0,
      vesselCountPrevYear: vesselMap[prevYm] || 0,
      tonnage: tonnageMap[ym] || 0,
      tonnagePrevYear: tonnageMap[prevYm] || 0,
      avgCycleHours: cycleMap[ym] ?? null,
      avgCycleHoursPrevYear: cycleMap[prevYm] ?? null,
    });
  }
  return buckets;
}

// Raw per-vessel tonnage in the window, tagged with the Shipper's eksportir name —
// the frontend groups by that name and ranks the top N.
async function ringkasanEksportirSource({ from, to }) {
  const [rows] = await pool.query(`
    SELECT bo.book_number, COALESCE(SUM(b.jumlah_muatan_tongkang), 0) AS tonnage, ${BO_EKSPORTIR_COLS}
    FROM booking_orders bo
    JOIN barges b ON b.booking_order_id = bo.id
    WHERE bo.selesai_muat_at >= ? AND bo.selesai_muat_at < ?
    GROUP BY bo.id
    HAVING tonnage > 0
    ORDER BY tonnage DESC
  `, [from, to]);
  return rows.map(r => ({ bookNumber: r.book_number, eksportir: r.eksportir || null, tonnage: Number(r.tonnage) || 0 }));
}

// Negara Tujuan is real Booking Order data (boCommercialFields' destinationNation)
// — counted over vessels that entered the Kawasan Pabean in the window.
async function ringkasanDestinationMix({ from, to }) {
  const [rows] = await pool.query(
    `SELECT detail FROM booking_orders WHERE masuk_kp_at BETWEEN ? AND ?`,
    [from, to]
  );
  const counts = new Map();
  rows.forEach(r => {
    const country = (asJson(r.detail).destinationNation || '').trim();
    if (!country) return;
    counts.set(country, (counts.get(country) || 0) + 1);
  });
  return [...counts.entries()]
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count);
}

// vessel_type is a real column ('Gear' / 'Gearless', the Booking Order form's own
// toggle).
async function ringkasanVesselTypeSplit({ from, to }) {
  const [rows] = await pool.query(`
    SELECT vessel_type, COUNT(*) AS n
    FROM booking_orders
    WHERE masuk_kp_at BETWEEN ? AND ?
    GROUP BY vessel_type
  `, [from, to]);
  return rows.map(r => ({ type: r.vessel_type || null, count: r.n }));
}

router.get('/ringkasan', async (req, res) => {
  await ready;
  const period = ringkasanParseWindow(req, res);
  if (!period) return;
  const previousPeriod = ringkasanPreviousPeriod(period);

  const [
    vesselCountCurrent, vesselCountPrevious,
    tonnageCurrent, tonnagePrevious,
    avgCycleHoursCurrent, avgCycleHoursPrevious,
    monthlyTrend, eksportirSource, destinationMix, vesselTypeSplit,
  ] = await Promise.all([
    ringkasanVesselCount(period), ringkasanVesselCount(previousPeriod),
    ringkasanTonnage(period), ringkasanTonnage(previousPeriod),
    ringkasanAvgCycleHours(period), ringkasanAvgCycleHours(previousPeriod),
    ringkasanMonthlyTrend(period), ringkasanEksportirSource(period),
    ringkasanDestinationMix(period), ringkasanVesselTypeSplit(period),
  ]);

  res.json({
    period: { from: period.from, to: period.to },
    previousPeriod: { from: previousPeriod.from, to: previousPeriod.to },
    summary: {
      vesselCount: { current: vesselCountCurrent, previous: vesselCountPrevious, deltaPct: ringkasanDeltaPct(vesselCountCurrent, vesselCountPrevious) },
      tonnage: { current: tonnageCurrent, previous: tonnagePrevious, deltaPct: ringkasanDeltaPct(tonnageCurrent, tonnagePrevious) },
      avgCycleHours: { current: avgCycleHoursCurrent, previous: avgCycleHoursPrevious, deltaPct: ringkasanDeltaPct(avgCycleHoursCurrent, avgCycleHoursPrevious) },
    },
    monthlyTrend,
    eksportirSource,
    destinationMix,
    vesselTypeSplit,
  });
});

// --- Aksi (requireMasterSupervisionWrite, ADR-0008/0011) ---------------------
// Every write here updates a bc_status/bc_muat_status column AND appends to
// bc_audit_log in the same request — the two must never happen separately, or
// the trail stops being trustworthy as "who decided this, and when."

router.post('/penelitian/form3d/:id/entry-decision', requireMasterSupervisionWrite, async (req, res) => {
  await ready;
  const id = Number(req.params.id);
  const { decision, note } = req.body || {};
  if (!['DISETUJUI', 'DITOLAK'].includes(decision)) return res.status(400).json({ error: 'invalid decision' });
  const reason = typeof note === 'string' ? note.trim() : '';
  if (decision === 'DITOLAK' && !reason) return res.status(400).json({ error: 'Alasan penolakan wajib diisi.' });

  const [[current]] = await pool.query(
    `SELECT f.bc_status, f.booking_order_id, f.form_3d_number, bo.book_number, bo.customer_id
     FROM form_3d f JOIN booking_orders bo ON bo.id = f.booking_order_id WHERE f.id = ?`,
    [id]
  );
  if (!current) return res.status(404).json({ error: 'form 3d not found' });

  await pool.query(
    'UPDATE form_3d SET bc_status = ?, decided_by_user_id = ?, decided_at = NOW() WHERE id = ?',
    [decision, req.user.sub, id]
  );
  if (decision === 'DISETUJUI') {
    await pool.query('UPDATE booking_orders SET masuk_kp_at = NOW() WHERE id = ? AND masuk_kp_at IS NULL', [current.booking_order_id]);
  }
  await writeAudit({
    entityType: 'form_3d_entry', entityId: id,
    action: decision === 'DISETUJUI' ? 'APPROVE' : 'REJECT',
    fromStatus: current.bc_status, toStatus: decision, note: reason || null, userId: req.user.sub,
  });
  // Process exception (C.7/D.4: alert when something goes wrong) — a rejected MV
  // entry needs the Shipper to act, so it goes on the pengawasan stream.
  if (decision === 'DITOLAK') {
    await notify({
      audienceRole: 'master', category: 'pengawasan', customerId: current.customer_id, bookNumber: current.book_number,
      message: `Booking Order ${current.book_number}: Form 3D ${current.form_3d_number} ditolak pada penelitian pemasukan Mother Vessel.${note ? ' Catatan: ' + note : ''}`,
    });
    // The reason also lands in the Booking Order's Percakapan thread (same shape as
    // POST /:bookNumber/chat with source 'pengawasan') so the Shipper sees it and can reply.
    const [[bo]] = await pool.query('SELECT review FROM booking_orders WHERE id = ?', [current.booking_order_id]);
    const review = asJson(bo.review) || {};
    review.chatMessages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
    review.chatMessages.push({
      senderId: req.user.sub, senderName: req.user.name, senderRole: 'master', senderTag: 'pengawasan',
      text: `Form 3D ${current.form_3d_number} ditolak (masuk Kawasan Pabean): ${reason}`, at: new Date().toISOString(),
    });
    await pool.query('UPDATE booking_orders SET review = ? WHERE id = ?', [JSON.stringify(review), current.booking_order_id]);
    await notify({
      audienceRole: 'customer', customerId: current.customer_id, bookNumber: current.book_number,
      message: `Booking Order ${current.book_number}: Form 3D ${current.form_3d_number} ditolak Bea Cukai. Lihat Percakapan untuk alasannya.`,
    });
  }
  res.json({ id, status: decision });
});

// Izin Muat (docs/adr/0015) — approving it is the moment loading starts, so it
// stamps booking_orders.mulai_muat_at. Gated on izinMuatKendala: this Form 3D is
// approved and has at least one barge (ADR-0017). Any one such Form 3D is enough;
// the order's other Form 3Ds may still be under research.
router.post('/penelitian/form3d/:id/izin-muat', requireMasterSupervisionWrite, async (req, res) => {
  await ready;
  const id = Number(req.params.id);
  const [[current]] = await pool.query(`
    SELECT f.bc_status, f.form_3d_number, bo.id AS booking_order_id, bo.book_number, bo.customer_id,
           bo.status, bo.masuk_kp_at, bo.mulai_muat_at,
           (SELECT COUNT(*) FROM barges b WHERE b.form_3d_id = f.id) AS total_barges
    FROM form_3d f JOIN booking_orders bo ON bo.id = f.booking_order_id WHERE f.id = ?
  `, [id]);
  if (!current) return res.status(404).json({ error: 'form 3d not found' });
  if (current.status === 'CANCELED') return res.status(409).json({ error: 'Booking order dibatalkan.' });
  if (current.bc_status !== 'DISETUJUI' || !current.masuk_kp_at) {
    return res.status(409).json({ error: 'Mother Vessel belum disetujui masuk Kawasan Pabean.' });
  }
  if (current.mulai_muat_at) return res.status(409).json({ error: 'Izin Muat sudah disetujui.' });
  const kendala = izinMuatKendala(current);
  if (kendala === 'MENUNGGU_KARGO') return res.status(409).json({ error: 'Belum ada tongkang pada Form 3D ini.' });

  await pool.query('UPDATE booking_orders SET mulai_muat_at = NOW() WHERE id = ? AND mulai_muat_at IS NULL', [current.booking_order_id]);
  await writeAudit({
    entityType: 'izin_muat', entityId: id, action: 'APPROVE',
    fromStatus: null, toStatus: 'DISETUJUI', note: null, userId: req.user.sub,
  });
  await notify({
    audienceRole: 'customer', customerId: current.customer_id, bookNumber: current.book_number,
    message: `Booking Order ${current.book_number}: Izin Muat disetujui Bea Cukai (Form 3D ${current.form_3d_number}). Pemuatan dapat dimulai.`,
  });
  res.json({ id, status: 'DISETUJUI' });
});

// Selesai Muat (docs/adr/0015) — recorded per vessel (Booking Order), one-way: no
// undo in the UI; a mistake is corrected outside the app. Logged like every Aksi.
router.post('/booking-order/:id/selesai-muat', requireMasterSupervisionWrite, async (req, res) => {
  await ready;
  const id = Number(req.params.id);
  const [[bo]] = await pool.query(
    'SELECT book_number, customer_id, status, mulai_muat_at, selesai_muat_at FROM booking_orders WHERE id = ?',
    [id]
  );
  if (!bo) return res.status(404).json({ error: 'booking order not found' });
  if (bo.status === 'CANCELED') return res.status(409).json({ error: 'Booking order dibatalkan.' });
  if (!bo.mulai_muat_at) return res.status(409).json({ error: 'Izin Muat belum disetujui.' });
  if (bo.selesai_muat_at) return res.status(409).json({ error: 'Selesai Muat sudah dicatat.' });

  await pool.query('UPDATE booking_orders SET selesai_muat_at = NOW() WHERE id = ? AND selesai_muat_at IS NULL', [id]);
  await writeAudit({
    entityType: 'selesai_muat', entityId: id, action: 'SELESAI_MUAT',
    fromStatus: null, toStatus: 'SELESAI', note: null, userId: req.user.sub,
  });
  await notify({
    audienceRole: 'customer', customerId: bo.customer_id, bookNumber: bo.book_number,
    message: `Booking Order ${bo.book_number}: pemuatan selesai. Silakan unggah Dokumen Pelengkap (Stowage Plan, Ship Particular, Time Sheet).`,
  });
  res.json({ id, status: 'SELESAI' });
});

const MUAT_ACTION_LABEL = {
  PROSES_PENELITIAN: 'TELITI',
  KONFIRMASI: 'KONFIRMASI',
  PENELITIAN_KEMBALI: 'PENELITIAN_KEMBALI',
  DISETUJUI: 'APPROVE',
};

router.post('/penelitian/form3d/:id/muat-decision', requireMasterSupervisionWrite, async (req, res) => {
  await ready;
  const id = Number(req.params.id);
  const { status, note } = req.body || {};
  if (!MUAT_ACTION_LABEL[status]) return res.status(400).json({ error: 'invalid status' });

  const [[current]] = await pool.query(
    `SELECT f.bc_muat_status, f.form_3d_number, bo.book_number, bo.customer_id
     FROM form_3d f JOIN booking_orders bo ON bo.id = f.booking_order_id WHERE f.id = ?`,
    [id]
  );
  if (!current) return res.status(404).json({ error: 'form 3d not found' });

  await pool.query(
    'UPDATE form_3d SET bc_muat_status = ?, muat_decided_by_user_id = ?, muat_decided_at = NOW() WHERE id = ?',
    [status, req.user.sub, id]
  );
  await writeAudit({
    entityType: 'form_3d_muat', entityId: id, action: MUAT_ACTION_LABEL[status],
    fromStatus: current.bc_muat_status, toStatus: status, note, userId: req.user.sub,
  });
  // Process exception — sent back for re-research means something in the loading
  // documents didn't check out (C.7/D.4).
  if (status === 'PENELITIAN_KEMBALI') {
    await notify({
      audienceRole: 'master', category: 'pengawasan', customerId: current.customer_id, bookNumber: current.book_number,
      message: `Booking Order ${current.book_number}: Form 3D ${current.form_3d_number} dikembalikan untuk penelitian ulang dokumen pemuatan.${note ? ' Catatan: ' + note : ''}`,
    });
  }
  res.json({ id, status });
});

const AUDIT_ENTITY_TYPES = ['form_3d_entry', 'barge', 'form_3d_muat', 'izin_muat', 'selesai_muat'];

router.get('/penelitian/audit', async (req, res) => {
  await ready;
  const { entityType, entityId } = req.query;
  if (!AUDIT_ENTITY_TYPES.includes(entityType) || !Number.isInteger(Number(entityId))) {
    return res.status(400).json({ error: 'invalid entityType/entityId' });
  }
  const [rows] = await pool.query(`
    SELECT a.action, a.from_status, a.to_status, a.note, a.decided_at, u.name AS decided_by_name
    FROM bc_audit_log a
    JOIN users u ON u.id = a.decided_by_user_id
    WHERE a.entity_type = ? AND a.entity_id = ?
    ORDER BY a.decided_at DESC
  `, [entityType, Number(entityId)]);
  res.json(rows.map(r => ({
    action: r.action, fromStatus: r.from_status, toStatus: r.to_status,
    note: r.note, decidedAt: r.decided_at, decidedByName: r.decided_by_name,
  })));
});

module.exports = router;
