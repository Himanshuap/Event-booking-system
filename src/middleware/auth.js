const jwt = require('jsonwebtoken');
const env = require('../config/env');
const authService = require('../services/authService');
const httpError = require('../utils/httpError');

async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw httpError('Login required', 401);

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw httpError('Invalid or expired token', 401);
  }

  // A valid token can outlive its user, so check the user still exists.
  // Outside the try: a database error must stay a 500, not become a 401
  req.user = await authService.getUser(Number(payload.sub));
  next();
}

// Use after requireAuth
function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') throw httpError('Admins only', 403);
  next();
}

module.exports = { requireAuth, requireAdmin };
