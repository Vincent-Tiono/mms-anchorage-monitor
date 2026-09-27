// Bea Cukai duration/cycle-time metrics, computed only from the DATETIME columns
// added in migrate-bea-cukai-entities.js (booking_orders.eta_dt/etd_dt/masuk_kp_at/
// mulai_muat_at/selesai_muat_at, barges.departure_time/eta). See ADR-0009 — those
// columns are NULL until the (still unbuilt) Bea Cukai module writes them, so every
// function here returns null on a missing/invalid input rather than guessing a
// value. The simulation layer (next prompt) is what backfills a display value where
// these return null — this module must never do that itself.

function toDate(v) {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Whole-hour resolution only — "5 Hari 12 Jam" never shows minutes, so there's
// nothing to gain from finer precision here.
function diffDaysHours(start, end) {
  const s = toDate(start);
  const e = toDate(end);
  if (!s || !e) return null;
  const ms = e.getTime() - s.getTime();
  if (ms < 0) return null; // end before start is bad data, not a duration to display
  const totalHours = Math.floor(ms / (60 * 60 * 1000));
  return { days: Math.floor(totalHours / 24), hours: totalHours % 24 };
}

// "Usia Masuk KP (Waktu Tunggu)" — Tab 2's default oldest-first sort column.
// `now` is a parameter (not read internally) so callers get a stable, testable value.
function usiaMasukKP(masuk_kp_at, now = new Date()) {
  return diffDaysHours(masuk_kp_at, now);
}

function durasiPemuatan(mulai_muat_at, selesai_muat_at) {
  return diffDaysHours(mulai_muat_at, selesai_muat_at);
}

// Shared by cycleTimePerVessel and cycleTimePerBarge: these three segments are
// inherently Mother-Vessel-level data (barges has no mulai_muat_at/selesai_muat_at
// of its own — see ADR-0009), so a barge's cycle time reuses its parent Booking
// Order's segments rather than computing its own.
//
// "Arrival" here is masuk_kp_at (the actual, supervision-recorded Kawasan Pabean
// entry), not eta_dt — eta_dt is an Estimate Arrival from the Shipper's Booking
// Order form, never an observed event, so it's the wrong anchor for a real cycle
// time. documentation is the tail after loading finishes and before the vessel's
// estimated departure, since there's no "actual departure" column yet.
function vesselSegments({ masuk_kp_at, mulai_muat_at, selesai_muat_at, etd_dt } = {}) {
  return {
    waiting: diffDaysHours(masuk_kp_at, mulai_muat_at),
    loading: diffDaysHours(mulai_muat_at, selesai_muat_at),
    documentation: diffDaysHours(selesai_muat_at, etd_dt),
  };
}

// vessel: { eta_dt, etd_dt, masuk_kp_at, mulai_muat_at, selesai_muat_at } — shaped
// like a booking_orders row. total is masuk_kp_at -> etd_dt (arrival at KP to
// departure), which equals the sum of the three segments when all are known.
function cycleTimePerVessel(vessel = {}) {
  return {
    total: diffDaysHours(vessel.masuk_kp_at, vessel.etd_dt),
    segments: vesselSegments(vessel),
  };
}

// barge: { departure_time, eta } — shaped like a barges row; this is the barge's
// own jetty-to-MV transit, which is independent of the MV's waiting/loading/
// documentation segments. Pass the parent booking_orders row as `vessel` to get
// those segments alongside the barge's own total; omit it and segments come back
// all null (the barge total is still computable on its own).
function cycleTimePerBarge(barge = {}, vessel) {
  return {
    total: diffDaysHours(barge.departure_time, barge.eta),
    segments: vessel ? vesselSegments(vessel) : { waiting: null, loading: null, documentation: null },
  };
}

// { days, hours } -> "5 Hari 12 Jam" (or "3 hari 8 jam" with capitalize: false).
// Passing null (the "we don't know yet" case) returns null, not a placeholder
// string — the caller decides how to render that ("-", "Belum diketahui", ...).
function formatDurationID(duration, { capitalize = true } = {}) {
  if (!duration) return null;
  const unit = capitalize ? ['Hari', 'Jam'] : ['hari', 'jam'];
  return `${duration.days} ${unit[0]} ${duration.hours} ${unit[1]}`;
}

module.exports = {
  usiaMasukKP,
  durasiPemuatan,
  cycleTimePerVessel,
  cycleTimePerBarge,
  formatDurationID,
};
