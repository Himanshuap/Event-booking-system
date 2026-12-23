const httpError = require('../../utils/httpError');

function checkSeats(seats, seatIds) {
  if (seats.length !== seatIds.length) throw httpError('Seat not found for this event', 404);
  if (seats.some((seat) => seat.status !== 'AVAILABLE')) {
    throw httpError('One or more seats are already taken', 409);
  }
}

module.exports = checkSeats;
