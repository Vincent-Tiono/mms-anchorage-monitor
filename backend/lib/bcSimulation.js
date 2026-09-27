// The ONLY place the Bea Cukai module is allowed to invent a value. Every field the
// module displays must be resolved through one of the functions below — nothing
// outside this file may fabricate data. See ADR-0009 and backend/lib/bcMetrics.js:
// real DATETIME columns are NULL until that module's write path fills them in, and
// this file supplies a display value only for whichever ones are still null.
//
// Determinism: seed every fabricated value from a caller-supplied natural key (a
// Form 3D number, vessel name, barge name — never a surrogate id, which can change
// across a reseed/migration) via `bcHash`, the same seeded-hash approach already
// used for mock data in frontend/js/dischargeMonitoring.js (dmHash). NEVER use
// Math.random() here: the customer screenshots these screens, and values that jump
// between refreshes destroy credibility. The one exception is map position, which
// is explicitly allowed to "drift" — that still goes through bcHash, keyed off a
// coarse time bucket instead of a random draw, so it's smooth and reproducible
// within a bucket rather than genuinely random.
//
// Flip SIMULATION_ENABLED (env BC_SIMULATION_ENABLED=false) to turn this entire
// layer off in one move once real data arrives — every function funnels through
// `resolve()` below, which is the single choke point that checks the flag.

const SIMULATION_ENABLED = process.env.BC_SIMULATION_ENABLED !== 'false';

// Ported verbatim from dmHash() in frontend/js/dischargeMonitoring.js — same
// algorithm, same guarantee (stable per string, across processes and restarts).
function bcHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

// [0, 1) — divide by 2^32, not the max hash value, so 1.0 is never reached
// (avoids an off-by-one when seededInt's range multiply rounds up).
function seededFloat(key) {
  return bcHash(key) / 4294967296;
}

// Integer in [min, max], inclusive on both ends.
function seededInt(key, min, max) {
  return min + (bcHash(key) % (max - min + 1));
}

function pad(n, width) {
  return String(n).padStart(width, '0');
}

function wrap(value) {
  return { value, simulated: true };
}

// The single choke point: real data always wins, then the enabled flag, then the
// fabricated fallback. Every simulate* function below is a thin wrapper around this.
function resolve(real, fallback) {
  if (real !== null && real !== undefined) return { value: real, simulated: false };
  if (!SIMULATION_ENABLED) return { value: null, simulated: false };
  return wrap(fallback());
}

// --- Timesheet-derived timings (mulai/selesai muat) ---------------------------
// Simulated only when a shipper hasn't uploaded a real timesheet yet. Each field
// resolves independently, so a real mulai_muat_at with a still-missing
// selesai_muat_at only fabricates the one that's actually missing.
//
// anchorAt (e.g. the order's masuk_kp_at or eta_dt) places the fabricated window
// near the vessel's real timeline instead of an arbitrary date; falls back to
// `now` if the caller has no better anchor.
function simulateMuatTimings(key, real = {}, { now = new Date(), anchorAt } = {}) {
  const anchor = anchorAt instanceof Date ? anchorAt : (anchorAt ? new Date(anchorAt) : now);
  const gapDays = seededInt(`${key}|muat-gap`, 3, 6);
  const recencyDays = seededInt(`${key}|muat-recency`, 0, 4);
  const startHour = seededInt(`${key}|muat-start-hour`, 7, 10);
  const startMinute = seededInt(`${key}|muat-start-min`, 0, 59);
  const endHour = seededInt(`${key}|muat-end-hour`, 14, 18);
  const endMinute = seededInt(`${key}|muat-end-min`, 0, 59);

  const mulaiFallback = new Date(anchor);
  mulaiFallback.setDate(mulaiFallback.getDate() - gapDays - recencyDays);
  mulaiFallback.setHours(startHour, startMinute, 0, 0);

  const selesaiFallback = new Date(mulaiFallback);
  selesaiFallback.setDate(selesaiFallback.getDate() + gapDays);
  selesaiFallback.setHours(endHour, endMinute, 0, 0);

  return {
    mulai: resolve(real.mulai_muat_at ?? null, () => mulaiFallback.toISOString()),
    selesai: resolve(real.selesai_muat_at ?? null, () => selesaiFallback.toISOString()),
  };
}

// --- Cycle time (backfills bcMetrics.cycleTimePerVessel/PerBarge's `total`) ---

function simulateCycleTimePerVessel(key, realTotal) {
  return resolve(realTotal, () => {
    const totalHours = seededInt(`${key}|cycle-vessel`, 4 * 24, 8 * 24);
    return { days: Math.floor(totalHours / 24), hours: totalHours % 24 };
  });
}

function simulateCycleTimePerBarge(key, realTotal) {
  return resolve(realTotal, () => {
    const totalHours = seededInt(`${key}|cycle-barge`, 8, 36);
    return { days: Math.floor(totalHours / 24), hours: totalHours % 24 };
  });
}

// --- Cargo tonnage -------------------------------------------------------------

function simulateJumlahMuatanTongkang(key, real) {
  return resolve(real, () => seededInt(`${key}|muatan-tongkang`, 5000, 12000));
}

// planTotal is the group's summed barge tonnage (its own, already-resolved
// Jumlah Muatan per Tongkang values) — the baseline this simulates a plausible
// final figure around. If the caller has no plan total to work from, there's
// nothing to simulate from either, so this returns bare null (bcMetrics' "we
// don't know" convention), not a fabricated {value,simulated} pair.
function simulateJumlahKargoFinal(key, real, planTotal) {
  if (real !== null && real !== undefined) return { value: real, simulated: false };
  if (planTotal == null) return null;
  if (!SIMULATION_ENABLED) return { value: null, simulated: false };
  const variancePct = seededFloat(`${key}|kargo-final-variance`) * 6 - 3; // -3%..+3%
  return wrap(Math.round(planTotal * (1 + variancePct / 100)));
}

// --- Document numbers ------------------------------------------------------------

function simulateSkabNumber(key, real, year = new Date().getFullYear()) {
  return resolve(real, () => `SKAB-${year}-${pad(seededInt(`${key}|skab`, 1, 9999), 4)}`);
}

function simulateLhvNumber(key, real, year = new Date().getFullYear()) {
  return resolve(real, () => `LHV-${year}-${pad(seededInt(`${key}|lhv`, 1, 9999), 4)}`);
}

function simulateLsNumber(key, real) {
  return resolve(real, () => `LS-${pad(seededInt(`${key}|ls`, 1, 99999), 5)}`);
}

// --- Asal Jetty ------------------------------------------------------------------

const JETTIES = [
  'Jetty Marina Balikpapan',
  'Jetty Tanjung Batu Bontang',
  'Jetty Sungai Guntung Banjarmasin',
  'Jetty Muara Berau',
  'Jetty Tarakan',
];

function simulateAsalJetty(key, real) {
  return resolve(real, () => JETTIES[seededInt(`${key}|jetty`, 0, JETTIES.length - 1)]);
}

// --- Voyage number, NPWP, buyer, destination -------------------------------------

function simulateVoyageNumber(key, real) {
  return resolve(real, () => `VG-${pad(seededInt(`${key}|voyage`, 1, 999), 3)}`);
}

// nn.nnn.nnn.n-nnn.nnn (15 digits). Each group is seeded independently so the
// digits don't visibly repeat; the first group avoids a leading zero for realism.
function simulateNpwp(key, real) {
  return resolve(real, () => {
    const g = (salt, digits, min = 0) => pad(seededInt(`${key}|npwp|${salt}`, min, 10 ** digits - 1), digits);
    return `${g('a', 2, 10)}.${g('b', 3)}.${g('c', 3)}.${g('d', 1)}-${g('e', 3)}.${g('f', 3)}`;
  });
}

// Fabricated but plausible placeholder names — not real companies. Used only
// behind {simulated:true} until a real buyer/destination is entered.
const BUYER_NAMES = [
  'PT Sumber Bara Nusantara',
  'Global Coal Trading Pte. Ltd.',
  'Asia Pacific Energy Resources',
  'PT Borneo Energi Lestari',
  'Continental Coal Import Corp.',
  'PT Mitra Tambang Kalimantan',
];

const DESTINATION_COUNTRIES = ['China', 'India', 'South Korea', 'Japan', 'Philippines', 'Vietnam', 'Taiwan'];

function simulateBuyerName(key, real) {
  return resolve(real, () => BUYER_NAMES[seededInt(`${key}|buyer`, 0, BUYER_NAMES.length - 1)]);
}

function simulateDestinationCountry(key, real) {
  return resolve(real, () => DESTINATION_COUNTRIES[seededInt(`${key}|destination`, 0, DESTINATION_COUNTRIES.length - 1)]);
}

// --- Map positions -----------------------------------------------------------

// Placeholder Kawasan Pabean boundary near the Muara Berau / Samarinda coal
// transshipment anchorage (East Kalimantan), matching the jetty list above. No
// real surveyed boundary exists yet (same mock-module precedent as ADR-0005) —
// this stands in for one, it is not the actual gazetted area.
const KAWASAN_PABEAN_POLYGON = [
  [-0.4200, 117.4550],
  [-0.4200, 117.5050],
  [-0.4750, 117.5050],
  [-0.4750, 117.4550],
];

function polygonCentroid(polygon) {
  const [sumLat, sumLon] = polygon.reduce(([lat, lon], p) => [lat + p[0], lon + p[1]], [0, 0]);
  return [sumLat / polygon.length, sumLon / polygon.length];
}

// Deterministic point inside the (convex) polygon: a blend of the centroid and a
// seeded vertex, capped at 0.85 toward the vertex to stay off the boundary. Drift
// across requests comes from `bucket` (a coarse slice of wall-clock time) folded
// into the seed — smooth and reproducible within a bucket, never Math.random().
const POSITION_DRIFT_BUCKET_MS = 15000;

function simulatePosition(key, real, { now = new Date() } = {}) {
  return resolve(real, () => {
    const bucket = Math.floor(now.getTime() / POSITION_DRIFT_BUCKET_MS);
    const centroid = polygonCentroid(KAWASAN_PABEAN_POLYGON);
    const vertex = KAWASAN_PABEAN_POLYGON[seededInt(`${key}|${bucket}|vertex`, 0, KAWASAN_PABEAN_POLYGON.length - 1)];
    const t = seededFloat(`${key}|${bucket}|blend`) * 0.85;
    return {
      lat: centroid[0] + (vertex[0] - centroid[0]) * t,
      lon: centroid[1] + (vertex[1] - centroid[1]) * t,
    };
  });
}

module.exports = {
  SIMULATION_ENABLED,
  bcHash,
  simulateMuatTimings,
  simulateCycleTimePerVessel,
  simulateCycleTimePerBarge,
  simulateJumlahMuatanTongkang,
  simulateJumlahKargoFinal,
  simulateSkabNumber,
  simulateLhvNumber,
  simulateLsNumber,
  simulateAsalJetty,
  simulateVoyageNumber,
  simulateNpwp,
  simulateBuyerName,
  simulateDestinationCountry,
  simulatePosition,
  KAWASAN_PABEAN_POLYGON,
};
