const app = require('./app');
const env = require('./config/env');
const pool = require('./db/pool');
const redis = require('./db/redis');
const startExpiryJob = require('./jobs/expiryJob');
const startRefundJob = require('./jobs/refundJob');
const prepareDatabase = require('./startup');

const SHUTDOWN_LIMIT_MS = 10_000;

async function start() {
  await prepareDatabase();
  const stopExpiryJob = await startExpiryJob();
  const stopRefundJob = startRefundJob();

  const server = app.listen(env.port, (err) => {
    if (err) throw err;
    console.log(`API running on http://localhost:${env.port}`);
  });

  // The host sends SIGTERM before it stops the app: finish open requests, then close everything
  async function shutdown() {
    console.log('Shutting down');
    setTimeout(() => process.exit(1), SHUTDOWN_LIMIT_MS).unref();
    await new Promise((resolve) => server.close(resolve));
    stopRefundJob();
    await stopExpiryJob();
    await pool.end();
    redis.disconnect();
    process.exit(0);
  }
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('Could not start:', err.message);
  process.exit(1);
});
