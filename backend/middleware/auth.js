const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('CRITICAL: JWT_SECRET not set in environment variables');
  process.exit(1);
}

const JWT_VERIFY_OPTIONS = { algorithms: ['HS256'] };

function getToken(req) {
  const authHeader = req.headers.authorization || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
}

function requireAuth(req, res, next) {
  const token = getToken(req);

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    req.auth = jwt.verify(token, JWT_SECRET, JWT_VERIFY_OPTIONS);
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.auth.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    return next();
  });
}

function requireCustomerOrAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    const requestedCustomerId = req.params.customerId || req.body.customerId;
    const isAdmin = req.auth.role === 'admin';
    const isOwner = req.auth.customerId && req.auth.customerId === requestedCustomerId;

    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: 'You are not allowed to access this customer profile' });
    }

    return next();
  });
}

module.exports = {
  requireAuth,
  requireAdmin,
  requireCustomerOrAdmin,
  JWT_SECRET,
  JWT_VERIFY_OPTIONS,
};
