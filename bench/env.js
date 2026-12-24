// Load this first: points the app at a separate database and Redis index for measurements.
// Empty = ignored, even if .env sets it: bench/setup.js drops its database
process.env.DATABASE_URL = '';
require('dotenv').config({ quiet: true });
if (process.env.DB_SSL === 'true') {
  throw new Error('DB_SSL=true means a hosted database. Benchmarks only run on a local one.');
}

process.env.DB_NAME = 'booking_test_bench';
const redisUrl = new URL(process.env.REDIS_URL);
redisUrl.pathname = '/5';
process.env.REDIS_URL = redisUrl.toString();

// All k6 traffic comes from one IP and a few users, so the limits must not get in the way
process.env.LOGIN_RATE_LIMIT = '1000000';
process.env.BOOKING_RATE_LIMIT = '1000000';
