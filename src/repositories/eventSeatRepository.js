const pool = require('../db/pool');

// Copies every seat of the event's venue into event_seats. Returns how many.
async function createForEvent(db, eventId, venueId) {
  const [result] = await db.query(
    `INSERT INTO event_seats (event_id, seat_id)
     SELECT ?, id FROM seats WHERE venue_id = ? ORDER BY id`,
    [eventId, venueId]
  );
  return result.affectedRows;
}

async function findSeatMap(eventId) {
  const [rows] = await pool.query(
    `SELECT es.id, s.row_label AS \`row\`, s.seat_number AS number, s.category,
            s.price_paise AS pricePaise, es.status
     FROM event_seats es
     JOIN seats s ON s.id = es.seat_id
     WHERE es.event_id = ?
     ORDER BY es.seat_id`,
    [eventId]
  );
  return rows;
}

// Plain read, no locks (used by optimistic locking)
async function findByIds(db, eventId, ids) {
  const [rows] = await db.query(
    'SELECT id, status, version FROM event_seats WHERE event_id = ? AND id IN (?) ORDER BY id',
    [eventId, ids]
  );
  return rows;
}

// Locks the rows until the transaction ends (used by pessimistic locking).
// FORCE INDEX (PRIMARY): InnoDB locks rows in the order it reads them, so reading by
// primary key guarantees every transaction locks in the same id order.
async function lockByIds(db, eventId, ids) {
  const [rows] = await db.query(
    `SELECT id, status, version
     FROM event_seats FORCE INDEX (PRIMARY)
     WHERE event_id = ? AND id IN (?)
     ORDER BY id
     FOR UPDATE`,
    [eventId, ids]
  );
  return rows;
}

// Only safe when the rows are already locked by this transaction
async function holdLocked(db, { ids, bookingId, holdMinutes }) {
  await db.query(
    `UPDATE event_seats
     SET status = 'HELD', booking_id = ?, held_until = NOW(3) + INTERVAL ? MINUTE,
         version = version + 1
     WHERE id IN (?)`,
    [bookingId, holdMinutes, ids]
  );
}

// Changes the row only if nobody changed it since we read `version`. Returns true if it worked.
async function holdIfVersion(db, { id, version, bookingId, holdMinutes }) {
  const [result] = await db.query(
    `UPDATE event_seats
     SET status = 'HELD', booking_id = ?, held_until = NOW(3) + INTERVAL ? MINUTE,
         version = version + 1
     WHERE id = ? AND version = ?`,
    [bookingId, holdMinutes, id, version]
  );
  return result.affectedRows === 1;
}

// MySQL compares the times, so there is one clock even with several app servers
async function hasExpiredHold(db, bookingId) {
  const [[row]] = await db.query(
    'SELECT COUNT(*) AS expired FROM event_seats WHERE booking_id = ? AND held_until <= NOW(3)',
    [bookingId]
  );
  return row.expired > 0;
}

async function findExpiredBookingIds(limit) {
  const [rows] = await pool.query(
    `SELECT DISTINCT booking_id AS bookingId
     FROM event_seats
     WHERE status = 'HELD' AND held_until <= NOW(3)
     LIMIT ?`,
    [limit]
  );
  return rows.map((row) => row.bookingId);
}

async function markBooked(db, bookingId) {
  await db.query(
    `UPDATE event_seats
     SET status = 'BOOKED', held_until = NULL, version = version + 1
     WHERE booking_id = ?`,
    [bookingId]
  );
}

async function release(db, bookingId) {
  await db.query(
    `UPDATE event_seats
     SET status = 'AVAILABLE', booking_id = NULL, held_until = NULL, version = version + 1
     WHERE booking_id = ?`,
    [bookingId]
  );
}

module.exports = {
  createForEvent, findSeatMap, findByIds, lockByIds, holdLocked, holdIfVersion,
  hasExpiredHold, findExpiredBookingIds, markBooked, release,
};
