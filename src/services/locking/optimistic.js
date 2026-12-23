const pool = require('../../db/pool');
const withTransaction = require('../../db/transaction');
const eventSeatRepository = require('../../repositories/eventSeatRepository');
const bookingRepository = require('../../repositories/bookingRepository');
const httpError = require('../../utils/httpError');
const checkSeats = require('./checkSeats');

// Optimistic: read without locking, and let the UPDATE ... WHERE version = ? detect
// whether somebody changed the seat after we read it.
async function hold({ userId, eventId, seatIds, holdMinutes }) {
  const seats = await eventSeatRepository.findByIds(pool, eventId, seatIds);
  checkSeats(seats, seatIds);

  return withTransaction(async (connection) => {
    const bookingId = await bookingRepository.create(connection, { userId, eventId });
    // seats are sorted by id: an UPDATE also locks its row, so the order still matters
    for (const { id, version } of seats) {
      const held = await eventSeatRepository.holdIfVersion(connection, {
        id, version, bookingId, holdMinutes,
      });
      // Throwing rolls back the booking and any seats already held
      if (!held) throw httpError('One or more seats are already taken', 409);
    }
    await bookingRepository.addSeats(connection, bookingId, seatIds);
    return bookingId;
  });
}

module.exports = { hold };
