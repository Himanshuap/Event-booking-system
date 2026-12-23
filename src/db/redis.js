const Redis = require('ioredis');
const env = require('../config/env');

// When Redis is down, fail at once instead of queueing commands until it is back:
// the callers know how to continue without it, and users should not have to wait.
const redis = new Redis(env.redisUrl, { enableOfflineQueue: false, maxRetriesPerRequest: 1 });

redis.on('error', (err) => console.error('Redis error:', err.message));

module.exports = redis;
