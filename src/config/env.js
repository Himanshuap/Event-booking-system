require('dotenv').config({ quiet: true });
const { parseDatabaseUrl, parseDbVariables } = require('./database');

// The database comes from DATABASE_URL (always TLS) if it is set, otherwise from the DB_* variables.
const { DATABASE_URL } = process.env;
const required = ['REDIS_URL', 'JWT_SECRET'];
if (!DATABASE_URL) required.push('DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME');
const paymentProvider = process.env.PAYMENT_PROVIDER || 'mock';
if (!['mock', 'razorpay'].includes(paymentProvider)) {
  throw new Error('PAYMENT_PROVIDER must be mock or razorpay');
}
if (paymentProvider === 'razorpay') {
  required.push('RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET');
}
const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}

// This is a demo: never take real money by accident
if (paymentProvider === 'razorpay' && !process.env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
  throw new Error('RAZORPAY_KEY_ID must be a test key (rzp_test_...)');
}
// Real keys are only letters and digits. Placeholder text would start fine and then fail at Pay.
if (
  paymentProvider === 'razorpay' &&
  !(/^rzp_test_[A-Za-z0-9]+$/.test(process.env.RAZORPAY_KEY_ID) &&
    /^[A-Za-z0-9]+$/.test(process.env.RAZORPAY_KEY_SECRET))
) {
  throw new Error(
    'RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is still a placeholder: copy the real test keys from the Razorpay dashboard'
  );
}

const lockStrategy = process.env.LOCK_STRATEGY || 'pessimistic';
if (!['pessimistic', 'optimistic'].includes(lockStrategy)) {
  throw new Error('LOCK_STRATEGY must be pessimistic or optimistic');
}

module.exports = {
  port: Number(process.env.PORT || 3000),
  db: DATABASE_URL ? parseDatabaseUrl(DATABASE_URL) : parseDbVariables(process.env),
  redisUrl: process.env.REDIS_URL,
  // Addresses of the proxies in front of the app, so req.ip is the visitor and not the proxy
  trustProxy: process.env.TRUST_PROXY || false,
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  lockStrategy,
  paymentProvider,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID,
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET,
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
  holdMinutes: Number(process.env.HOLD_MINUTES || 10),
  seatMapCache: process.env.SEAT_MAP_CACHE !== 'off',
  // Requests per minute
  loginRateLimit: Number(process.env.LOGIN_RATE_LIMIT || 10),
  bookingRateLimit: Number(process.env.BOOKING_RATE_LIMIT || 20),
  expiryJobEveryMs: Number(process.env.EXPIRY_JOB_EVERY_MS || 15000),
};
