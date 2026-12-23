const redis = require('../db/redis');
const env = require('../config/env');

// Short, because it is also the longest time a stale seat map can live (see README)
const TTL_SECONDS = 10;
const keyFor = (eventId) => `seat-map:${eventId}`;

// If Redis is down the app must still work, only slower. So errors are logged, not thrown.
async function ignoreErrors(work) {
  try {
    return await work();
  } catch (err) {
    console.error('Seat map cache error:', err.message);
    return null;
  }
}

// Works with JSON text, not objects: parsing it here only to stringify it again for the
// response costs more CPU than the cache saves.
async function get(eventId) {
  if (!env.seatMapCache) return null;
  return ignoreErrors(() => redis.get(keyFor(eventId)));
}

async function set(eventId, json) {
  if (!env.seatMapCache) return;
  await ignoreErrors(() => redis.set(keyFor(eventId), json, 'EX', TTL_SECONDS));
}

// Call this AFTER the commit. Before it, another request could cache the old data again.
async function invalidate(eventId) {
  await ignoreErrors(() => redis.del(keyFor(eventId)));
}

module.exports = { get, set, invalidate };
