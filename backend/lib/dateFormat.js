// Parses the app's Indonesian date/time strings — "dd-MM-yyyy" (Booking Order
// eta/etd) or "dd-MM-yyyy HH:mm:ss" (barge departure/ETA) — into a MySQL DATETIME
// literal ("yyyy-MM-dd HH:mm:ss"). Returns null for blank/unparseable input rather
// than throwing, since these are always optional/best-effort DATETIME mirrors of a
// string column that remains the source of truth for the customer-facing UI.
const RE = /^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/;

function parseIndoDateTime(input) {
  if (!input || typeof input !== 'string') return null;
  const m = RE.exec(input.trim());
  if (!m) return null;
  const [, dd, mm, yyyy, hh = '00', mi = '00', ss = '00'] = m;
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

module.exports = { parseIndoDateTime };
