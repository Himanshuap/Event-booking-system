async function create(db, { userId, eventId }) {
  const [result] = await db.query('INSERT INTO bookings (user_id, event_id) VALUES (?, ?)', [
    userId,
    eventId,
  ]);
  return result.insertId;
}

// Saves today's price with the booking, so later price changes do not affect it
async function addSeats(db, bookingId, eventSeatIds) {
  await db.query(
    `INSERT INTO booking_seats (booking_id, event_seat_id, price_paise)
     SELECT ?, es.id, s.price_paise
     FROM event_seats es
     JOIN seats s ON s.id = es.seat_id
     WHERE es.id IN (?)`,
    [bookingId, eventSeatIds]
  );
}

module.exports = { create, addSeats };
