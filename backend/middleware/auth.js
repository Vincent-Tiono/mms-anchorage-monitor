const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = (header.startsWith('Bearer ') ? header.slice(7) : null) || req.query.token || null;
  if (!token) return res.status(401).json({ error: 'missing token' });

  try {
    const decoded = jwt.verify(token, process.env.PDP_JWT_SECRET);
    // Tokens signed before the multi-tenancy migration (see backend/scripts/migrate-multi-tenancy.js)
    // carry no role/customerId, which would otherwise fail confusingly downstream (400s from
    // resolveCustomerId, 403s from requireCustomerWrite) instead of asking for a clean re-login.
    if (decoded.role !== 'customer' && decoded.role !== 'master') {
      return res.status(401).json({ error: 'session outdated, please log in again' });
    }
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'invalid or expired token' });
  }
}

function requireMaster(req, res, next) {
  if (req.user?.role !== 'master') return res.status(403).json({ error: 'master role required' });
  next();
}

// A customer user is always scoped to their own customer_id. Master has no customer_id of
// its own and must say which customer it's looking at via ?customerId= (drill-down).
function resolveCustomerId(req) {
  if (req.user?.role === 'master') {
    const id = parseInt(req.query.customerId, 10);
    return Number.isInteger(id) ? id : null;
  }
  return req.user?.customerId ?? null;
}

// Master is read-only (ADR-0002) — only a customer account may write.
function requireCustomerWrite(req, res, next) {
  if (req.user?.role !== 'customer') return res.status(403).json({ error: 'master is read-only' });
  next();
}

module.exports = { requireAuth, requireMaster, resolveCustomerId, requireCustomerWrite };
