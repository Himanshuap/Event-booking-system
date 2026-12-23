const pool = require('../db/pool');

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

// Locks the booking, so confirm, cancel and expire can never run at the same time for it
async function lockById(db, id) {
  const [rows] = await db.query(
    `SELECT id, user_id AS userId, event_id AS eventId, status
     FROM bookings WHERE id = ? FOR UPDATE`,
    [id]
  );
  return rows[0];
}

async function updateStatus(db, id, status) {
  await db.query('UPDATE bookings SET status = ? WHERE id = ?', [status, id]);
}

// ANY_VALUE: a booking has one event and one venue. MySQL knows that from the keys, TiDB does not.
// heldUntil comes from event_seats only while those seats still belong to this booking
const SELECT_DETAILS = `
  SELECT b.id, b.status, b.created_at AS createdAt,
         ANY_VALUE(e.id) AS eventId, ANY_VALUE(e.name) AS event,
         ANY_VALUE(e.starts_at) AS startsAt,
         ANY_VALUE(v.name) AS venue, ANY_VALUE(v.city) AS city,
         GROUP_CONCAT(CONCAT(s.row_label, s.seat_number) ORDER BY s.id SEPARATOR ', ') AS seats,
         CAST(SUM(bs.price_paise) AS UNSIGNED) AS totalPaise,
         MIN(CASE WHEN es.booking_id = b.id THEN es.held_until END) AS heldUntil
  FROM bookings b
  JOIN events e ON e.id = b.event_id
  JOIN venues v ON v.id = e.venue_id
  JOIN booking_seats bs ON bs.booking_id = b.id
  JOIN event_seats es ON es.id = bs.event_seat_id
  JOIN seats s ON s.id = es.seat_id`;

async function findDetails(db, id) {
  const [rows] = await db.query(`${SELECT_DETAILS} WHERE b.id = ? GROUP BY b.id`, [id]);
  return rows[0];
}

async function findByUser(userId, limit) {
  const [rows] = await pool.query(
    `${SELECT_DETAILS} WHERE b.user_id = ? GROUP BY b.id ORDER BY b.id DESC LIMIT ?`,
    [userId, limit]
  );
  return rows;
}

module.exports = {
  create, addSeats, lockById, updateStatus, findDetails, findByUser,
};
