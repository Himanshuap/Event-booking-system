const redis = require('../db/redis');
const healthRepository = require('../repositories/healthRepository');

async function check() {
  let database = 'up';
  try {
    await healthRepository.ping();
  } catch (err) {
    console.error('Health check: database error:', err.message);
    database = 'down';
  }
  // Only the connection state, no PING: the host calls this every few seconds, and a command
  // each time could use up the free Redis limit. The app also works without Redis.
  return { ok: database === 'up', database, redis: redis.status === 'ready' ? 'up' : 'down' };
}

module.exports = { check };
