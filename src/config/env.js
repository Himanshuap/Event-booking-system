require('dotenv').config({ quiet: true });
const parseDatabaseUrl = require('./databaseUrl');

// Hosted database: one DATABASE_URL (TLS). Local MySQL: the DB_* variables.
const { DATABASE_URL } = process.env;
const required = ['REDIS_URL', 'JWT_SECRET'];
if (!DATABASE_URL) required.push('DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME');
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}

const lockStrategy = process.env.LOCK_STRATEGY || 'pessimistic';
if (!['pessimistic', 'optimistic'].includes(lockStrategy)) {
  throw new Error('LOCK_STRATEGY must be pessimistic or optimistic');
}

module.exports = {
  port: Number(process.env.PORT || 3000),
  db: DATABASE_URL
    ? parseDatabaseUrl(DATABASE_URL)
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
      },
  redisUrl: process.env.REDIS_URL,
  // Addresses of the proxies in front of the app, so req.ip is the visitor and not the proxy
  trustProxy: process.env.TRUST_PROXY || false,
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  lockStrategy,
  holdMinutes: Number(process.env.HOLD_MINUTES || 10),
  seatMapCache: process.env.SEAT_MAP_CACHE !== 'off',
  // Requests per minute
  loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT || 10),
  bookingRateLimit: Number(process.env.BOOKING_RATE_LIMIT || 20),
  expiryJobEveryMs: Number(process.env.EXPIRY_JOB_EVERY_MS || 15000),
};
