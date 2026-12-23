require('dotenv').config({ quiet: true });

const required = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'REDIS_URL', 'JWT_SECRET'];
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
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  },
  redisUrl: process.env.REDIS_URL,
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
