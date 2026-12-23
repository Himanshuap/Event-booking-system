const env = require('../config/env');
const eventService = require('./eventService');
const pessimistic = require('./locking/pessimistic');
const optimistic = require('./locking/optimistic');
const httpError = require('../utils/httpError');

// Strategy pattern: both have the same hold() function, LOCK_STRATEGY picks one
const strategies = { pessimistic, optimistic };

async function holdSeats({ userId, eventId, seatIds }) {
  const event = await eventService.getEvent(eventId);
  if (event.startsAt <= new Date()) throw httpError('This event has already started', 409);

  // Always lock in the same order. Otherwise A locks 1 then wants 2, while B locks 2
  // then wants 1, and both wait forever (deadlock).
  const sortedIds = [...seatIds].sort((a, b) => a - b);
  const bookingId = await strategies[env.lockStrategy].hold({
    userId, eventId, seatIds: sortedIds, holdMinutes: env.holdMinutes,
  });
  return { id: bookingId, eventId, status: 'HELD', seatIds: sortedIds };
}

module.exports = { holdSeats };
