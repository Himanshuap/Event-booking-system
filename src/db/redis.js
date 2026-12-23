const Redis = require('ioredis');
const env = require('../config/env');

// Fail fast when Redis is down: the callers know how to continue without it
const redis = new Redis(env.redisUrl, { maxRetriesPerRequest: 1 });

redis.on('error', (err) => console.error('Redis error:', err.message));

module.exports = redis;
