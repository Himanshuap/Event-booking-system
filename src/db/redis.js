const Redis = require('ioredis');
const env = require('../config/env');

const redis = new Redis(env.redisUrl);

redis.on('error', (err) => console.error('Redis error:', err.message));

module.exports = redis;
