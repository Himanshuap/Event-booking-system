const redis = require('../db/redis');
const httpError = require('../utils/httpError');

// Fixed window counter: at most `limit` requests per key in each window.
function rateLimit({ name, limit, windowSeconds, keyOf }) {
  return async (req, res, next) => {
    const key = `rate:${name}:${keyOf(req)}`;
    let count;
    let ttl;
    try {
      // MULTI runs these together, so the counter can never exist without an expiry time
      const results = await redis
        .multi()
        .set(key, 0, 'EX', windowSeconds, 'NX')
        .incr(key)
        .ttl(key)
        .exec();
      count = results[1][1];
      ttl = results[2][1];
    } catch (err) {
      // Redis down: let requests through, instead of blocking every login and booking
      console.error('Rate limit error:', err.message);
      return next();
    }

    if (count > limit) {
      res.set('Retry-After', String(ttl));
      throw httpError('Too many requests, please try again later', 429);
    }
    next();
  };
}

module.exports = rateLimit;
