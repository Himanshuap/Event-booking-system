const jwt = require('jsonwebtoken');
const env = require('../config/env');
const httpError = require('../utils/httpError');

function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw httpError('Login required', 401);

  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    req.user = { id: Number(payload.sub), role: payload.role };
  } catch {
    throw httpError('Invalid or expired token', 401);
  }
  next();
}

// Use after requireAuth
function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') throw httpError('Admins only', 403);
  next();
}

module.exports = { requireAuth, requireAdmin };
