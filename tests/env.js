// Runs before each test file, before any app code is loaded.
// Empty = ignored, even if .env sets it. Tests delete data: they must never use the hosted database.
process.env.DATABASE_URL = '';
// The same for Razorpay: tests never call the real one, even if .env has keys
process.env.PAYMENT_PROVIDER = 'mock';
require('dotenv').config({ quiet: true });
const { testDbName } = require('./testDb');

const workerId = process.env.JEST_WORKER_ID;
process.env.DB_NAME = testDbName(workerId);

// Dev uses Redis index 0, test workers use 1, 2, 3, 4
const redisUrl = new URL(process.env.REDIS_URL);
redisUrl.pathname = `/${workerId}`;
process.env.REDIS_URL = redisUrl.toString();
