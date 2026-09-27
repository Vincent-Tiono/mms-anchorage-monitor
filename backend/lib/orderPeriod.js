// SQL for a Booking Order's ETA~ETD span (expects the order aliased as `bo`). ETA/ETD are
// dd-MM-yyyy strings (etd lives in the detail JSON), so they're parsed in SQL. Span bounds
// tolerate a missing end: an order with only an ETA (or only an ETD) is a one-day span.
const etaDay = `STR_TO_DATE(SUBSTRING_INDEX(COALESCE(NULLIF(bo.eta, ''), JSON_UNQUOTE(JSON_EXTRACT(bo.detail, '$.eta'))), ' ', 1), '%d-%m-%Y')`;
const etdDay = `STR_TO_DATE(SUBSTRING_INDEX(JSON_UNQUOTE(JSON_EXTRACT(bo.detail, '$.etd')), ' ', 1), '%d-%m-%Y')`;
const spanStart = `LEAST(COALESCE(${etaDay}, ${etdDay}), COALESCE(${etdDay}, ${etaDay}))`;
const spanEnd = `GREATEST(COALESCE(${etaDay}, ${etdDay}), COALESCE(${etdDay}, ${etaDay}))`;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// Shape check plus a real calendar day (rejects e.g. 2026-10-00 or 2026-02-30, which MySQL errors on).
function isIsoDay(s) {
  if (!ISO_DAY.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Reads the optional inclusive `from`/`to` (yyyy-MM-dd) query days of a dashboard request.
// Either bound may be omitted (open-ended; both omitted = all time). Returns { error } when a
// bound is malformed or from is after to, otherwise { from, to } with '' for an omitted bound.
function parsePeriodQuery(query) {
  const from = query.from ? String(query.from) : '';
  const to = query.to ? String(query.to) : '';
  if ((from && !isIsoDay(from)) || (to && !isIsoDay(to))) return { error: 'invalid from/to' };
  if (from && to && from > to) return { error: 'from must not be after to' };
  return { from, to };
}

// SQL condition + params for "the order's ETA~ETD span overlaps [from, to]". Empty bounds are
// unbounded, so no bounds is all time (an order with no dates then still counts; with any bound
// set, an undated order never matches).
function spanOverlapsPeriod({ from, to }) {
  const clauses = [];
  const params = [];
  if (from) { clauses.push(`${spanEnd} >= ?`); params.push(from); }
  if (to) { clauses.push(`${spanStart} <= ?`); params.push(to); }
  return { sql: clauses.length ? `(${clauses.join(' AND ')})` : '1=1', params };
}

module.exports = { etaDay, etdDay, spanStart, spanEnd, parsePeriodQuery, spanOverlapsPeriod };
