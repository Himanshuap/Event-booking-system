const { Queue, Worker } = require('bullmq');
const env = require('../config/env');
const bookingService = require('../services/bookingService');

const QUEUE_NAME = 'expire-holds';
// removeOn...: a finished job must disappear, or its id would block the next one
const JOB_OPTIONS = { jobId: 'release-expired-holds', removeOnComplete: true, removeOnFail: true };

// Every few seconds: ask MySQL whether a hold has expired, and only then add a job.
// Not a BullMQ repeating job: that one always waits in Redis, which makes the worker poll every
// 10 seconds, about 820,000 commands a month while idle. The free Upstash limit is 500,000.
async function startExpiryJob({ everyMs = env.expiryJobEveryMs } = {}) {
  const queue = new Queue(QUEUE_NAME, { connection: { url: env.redisUrl } });
  const worker = new Worker(QUEUE_NAME, () => bookingService.releaseExpiredHolds(), {
    // BullMQ requires null here, because its worker waits on Redis with a blocking command
    connection: { url: env.redisUrl, maxRetriesPerRequest: null },
    drainDelay: 180, // an idle worker asks Redis every 3 minutes; a new job still wakes it at once
    stalledInterval: 5 * 60_000, // look for jobs of crashed workers every 5 min instead of 30 s
  });

  queue.on('error', (err) => console.error('Expiry queue error:', err.message));
  worker.on('error', (err) => console.error('Expiry worker error:', err.message));
  worker.on('failed', (job, err) => console.error('Expiry job failed:', err.message));

  let checking = false;
  async function check() {
    if (checking) return; // the last check is still waiting, for example because Redis is down
    checking = true;
    try {
      // Same jobId: with several servers there is still only one job at a time
      if (await bookingService.hasExpiredHolds()) await queue.add('release', {}, JOB_OPTIONS);
    } catch (err) {
      console.error('Expiry check failed:', err.message);
    } finally {
      checking = false;
    }
  }
  const timer = setInterval(check, everyMs);

  return async function stop() {
    clearInterval(timer);
    await worker.close();
    await queue.close();
  };
}

module.exports = startExpiryJob;
