const eventSeatRepository = require('../../repositories/eventSeatRepository');
const bookingRepository = require('../../repositories/bookingRepository');
const checkSeats = require('./checkSeats');

// Pessimistic: lock first, then check. Everyone else waits at the SELECT ... FOR UPDATE
// until we commit, and then sees the seat as HELD.
// Must run inside a transaction.
async function hold(connection, { userId, eventId, seatIds, holdMinutes }) {
  const seats = await eventSeatRepository.lockByIds(connection, eventId, seatIds);
  checkSeats(seats, seatIds);

  const bookingId = await bookingRepository.create(connection, { userId, eventId });
  await eventSeatRepository.holdLocked(connection, { ids: seatIds, bookingId, holdMinutes });
  await bookingRepository.addSeats(connection, bookingId, seatIds);
  return bookingId;
}

module.exports = { hold };
