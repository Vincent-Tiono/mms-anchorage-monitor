// Registers a Booking Order's Form 3Ds and barge trips with the Bea Cukai module
// (form_3d / barges tables) — see docs/adr/0015. Master's order-level Approve is the
// operator's "booking OK", not a customs decision, so everything lands at
// PROSES_PENELITIAN and the customs entry decision happens later in Penelitian.
//
// Registration is additive: re-approving an edited order only adds what's new.
// Rows customs has already moved past PROSES_PENELITIAN keep their decisions; rows
// the Shipper removed from the order stay in the customs tables (customs records
// never vanish) and a one-time note is posted to the order's Percakapan thread.

const pool = require('../db/pool');
const { parseIndoDateTime } = require('./dateFormat');

// A customs decision that locks a Form 3D against Shipper removal or reassignment
// once the vessel has entered the Kawasan Pabean. Barges have no customs decision
// (ADR-0017); they lock on the vessel's entry itself.
const BC_DECIDED_STATUSES = ['DISETUJUI', 'DITOLAK'];

function form3dNumber(f) {
  return ((f && f.value) || '').trim();
}

// The Form 3D a barge trip belongs to. The Barge Schedule no longer lets the Shipper pick one,
// so a trip joins the order's first Form 3D — unless it still carries an earlier pick that
// names one of the order's current Form 3Ds, which keeps trips already registered with
// customs under that Form 3D in place.
function bargeForm3dNumber(barge, form3Ds) {
  const numbers = form3Ds.map(form3dNumber).filter(Boolean);
  const picked = ((barge && barge.form3DNumber) || '').trim();
  if (picked && numbers.includes(picked)) return picked;
  return numbers[0] || '';
}

function bargeColumns(b) {
  return [
    b.barge || null,
    b.tug || null,
    Number(b.aktual) || null,
    b.skabStoredFilename || null,
    b.lhvStoredFilename || null,
    b.dep || null,
    parseIndoDateTime(b.date || ''),
    parseIndoDateTime(b.eta || ''),
  ];
}

// Mutates `review` (stamps review.barges[i].bcBargeId, appends removal notes to
// review.chatMessages, tracks review.bcRemovedNotified) — the caller persists it.
// `user` is the approving Master user ({ sub, name }); pass null to skip chat notes
// (e.g. the one-off data fix script, which has no acting user).
async function registerOrderWithCustoms({ bookingOrder, review, user }) {
  const form3Ds = Array.isArray(review.form3Ds) ? review.form3Ds : [];
  const barges = Array.isArray(review.barges) ? review.barges : [];
  const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');

  const [existingForms] = await pool.query(
    'SELECT id, form_3d_number FROM form_3d WHERE booking_order_id = ?',
    [bookingOrder.id]
  );
  const formIdByNumber = new Map(existingForms.map(f => [f.form_3d_number, f.id]));

  for (const f of form3Ds) {
    const number = form3dNumber(f);
    if (!number || formIdByNumber.has(number)) continue;
    try {
      const [result] = await pool.query(
        `INSERT INTO form_3d
          (customer_id, booking_order_id, form_3d_number, stored_filename, original_filename, submitted_at, bc_status)
         VALUES (?, ?, ?, ?, ?, ?, 'PROSES_PENELITIAN')`,
        [bookingOrder.customer_id, bookingOrder.id, number, f.storedFilename || null, f.fileName || null, nowSql]
      );
      formIdByNumber.set(number, result.insertId);
    } catch (err) {
      // form_3d_number is globally unique — a number already registered by another
      // order is skipped, same as before this module existed.
      if (err.code !== 'ER_DUP_ENTRY') throw err;
    }
  }

  const [existingBarges] = await pool.query(
    'SELECT id, bc_status FROM barges WHERE booking_order_id = ?',
    [bookingOrder.id]
  );
  const bargeById = new Map(existingBarges.map(b => [b.id, b]));
  // Rows copied in before trips carried a bcBargeId (migrate-bea-cukai-entities.js,
  // seed data) were inserted in array order — adopt them by position rather than
  // registering duplicates, as long as the counts still line up.
  if (barges.length && !barges.some(b => b.bcBargeId) && existingBarges.length === barges.length) {
    const byId = existingBarges.slice().sort((a, b) => a.id - b.id);
    barges.forEach((b, i) => { b.bcBargeId = byId[i].id; });
  }

  for (const b of barges) {
    const formId = formIdByNumber.get(bargeForm3dNumber(b, form3Ds)) || null;
    const existing = b.bcBargeId ? bargeById.get(b.bcBargeId) : null;
    if (existing) {
      // Still undecided — follow the Shipper's latest schedule and Form 3D pick.
      if (existing.bc_status === 'PROSES_PENELITIAN') {
        await pool.query(
          `UPDATE barges SET form_3d_id = ?, nama_tongkang = ?, nama_tug_boat = ?, jumlah_muatan_tongkang = ?,
             dokumen_skab = ?, dokumen_lhv = ?, asal_jetty = ?, departure_time = ?, eta = ?
           WHERE id = ?`,
          [formId, ...bargeColumns(b), existing.id]
        );
      }
      continue;
    }
    const [result] = await pool.query(
      `INSERT INTO barges
        (customer_id, booking_order_id, form_3d_id, nama_tongkang, nama_tug_boat, jumlah_muatan_tongkang,
         dokumen_skab, dokumen_lhv, asal_jetty, departure_time, eta, bc_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PROSES_PENELITIAN')`,
      [bookingOrder.customer_id, bookingOrder.id, formId, ...bargeColumns(b)]
    );
    b.bcBargeId = result.insertId;
  }

  if (!user) return;
  const keptNumbers = new Set(form3Ds.map(form3dNumber).filter(Boolean));
  const keptBargeIds = new Set(barges.map(b => b.bcBargeId).filter(Boolean));
  const [allBarges] = await pool.query(
    'SELECT id, nama_tongkang FROM barges WHERE booking_order_id = ?',
    [bookingOrder.id]
  );
  const removed = [
    ...existingForms.filter(f => !keptNumbers.has(f.form_3d_number))
      .map(f => ({ key: `form3d:${f.id}`, text: `Form 3D ${f.form_3d_number}` })),
    ...allBarges.filter(b => !keptBargeIds.has(b.id))
      .map(b => ({ key: `barge:${b.id}`, text: `Tongkang ${b.nama_tongkang || '#' + b.id}` })),
  ];
  const notified = new Set(Array.isArray(review.bcRemovedNotified) ? review.bcRemovedNotified : []);
  const fresh = removed.filter(r => !notified.has(r.key));
  if (!fresh.length) return;
  review.chatMessages = Array.isArray(review.chatMessages) ? review.chatMessages : [];
  const at = new Date().toISOString();
  for (const r of fresh) {
    review.chatMessages.push({
      senderId: user.sub, senderName: user.name, senderRole: 'master', senderTag: 'operator',
      text: `Catatan: ${r.text} telah dihapus dari Booking Order ini, namun tetap tercatat pada data Pengawasan Pabean.`,
      at,
    });
    notified.add(r.key);
  }
  review.bcRemovedNotified = [...notified];
}

// Once the vessel has entered the Kawasan Pabean, a Form 3D customs has already
// decided, and every barge of the order, can't be removed or reassigned by the Shipper. Returns an error
// message, or null when `nextReview` respects every lock.
async function customsLockViolation(bookingOrder, nextReview) {
  if (!bookingOrder.masuk_kp_at) return null;
  const form3Ds = Array.isArray(nextReview.form3Ds) ? nextReview.form3Ds : [];
  const barges = Array.isArray(nextReview.barges) ? nextReview.barges : [];

  const [decidedForms] = await pool.query(
    'SELECT form_3d_number FROM form_3d WHERE booking_order_id = ? AND bc_status IN (?)',
    [bookingOrder.id, BC_DECIDED_STATUSES]
  );
  const keptNumbers = new Set(form3Ds.map(form3dNumber));
  const lostForm = decidedForms.find(f => !keptNumbers.has(f.form_3d_number));
  if (lostForm) {
    return `Form 3D ${lostForm.form_3d_number} sudah diputuskan Bea Cukai dan tidak dapat dihapus atau diubah.`;
  }

  const [lockedBarges] = await pool.query(
    `SELECT b.id, b.nama_tongkang, f.form_3d_number
     FROM barges b LEFT JOIN form_3d f ON f.id = b.form_3d_id
     WHERE b.booking_order_id = ?`,
    [bookingOrder.id]
  );
  for (const d of lockedBarges) {
    const b = barges.find(x => x.bcBargeId === d.id);
    const label = `Tongkang ${d.nama_tongkang || '#' + d.id}`;
    if (!b) return `${label} sudah tercatat di Bea Cukai dan tidak dapat dihapus.`;
    if (d.form_3d_number && bargeForm3dNumber(b, form3Ds) !== d.form_3d_number) {
      return `${label} sudah tercatat di Bea Cukai di bawah Form 3D ${d.form_3d_number} dan tidak dapat dipindahkan.`;
    }
  }
  return null;
}

module.exports = { registerOrderWithCustoms, customsLockViolation };
