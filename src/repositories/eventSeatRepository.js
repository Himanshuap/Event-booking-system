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
     ORDER BY s.id`,
    [eventId]
  );
  return rows;
}

module.exports = { createForEvent, findSeatMap };
