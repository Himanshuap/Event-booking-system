const { Queue, Worker } = require('bullmq');
const env = require('../config/env');
const bookingService = require('../services/bookingService');

const QUEUE_NAME = 'expire-holds';

// Starts the repeating job. The schedule lives in Redis, so with several app servers
// each run is still picked up by only one worker.
async function startExpiryJob({ everyMs = env.expiryJobEveryMs } = {}) {
  const queue = new Queue(QUEUE_NAME, { connection: { url: env.redisUrl } });
  const worker = new Worker(QUEUE_NAME, () => bookingService.releaseExpiredHolds(), {
    // BullMQ requires null here, because its worker waits on Redis with a blocking command
    connection: { url: env.redisUrl, maxRetriesPerRequest: null },
  });

  queue.on('error', (err) => console.error('Expiry queue error:', err.message));
  worker.on('error', (err) => console.error('Expiry worker error:', err.message));
  worker.on('failed', (job, err) => console.error('Expiry job failed:', err.message));

  await queue.upsertJobScheduler(
    'release-expired-holds',
    { every: everyMs },
    { opts: { removeOnComplete: true, removeOnFail: 50 } }
  );

  return async function stop() {
    await worker.close();
    await queue.close();
  };
}

module.exports = startExpiryJob;
