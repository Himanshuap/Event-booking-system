const pool = require('../db/pool');

async function create(db, { name, city }) {
  const [result] = await db.query('INSERT INTO venues (name, city) VALUES (?, ?)', [name, city]);
  return result.insertId;
}

// VALUES ? expands to one (...) group per seat, so all seats go in one query
async function createSeats(db, venueId, seats) {
  const rows = seats.map((s) => [venueId, s.row, s.number, s.category, s.pricePaise]);
  await db.query(
    'INSERT INTO seats (venue_id, row_label, seat_number, category, price_paise) VALUES ?',
    [rows]
  );
}

async function findId(db, { name, city }) {
  const [rows] = await db.query('SELECT id FROM venues WHERE city = ? AND name = ?', [city, name]);
  return rows[0]?.id;
}

async function findAll() {
  const [rows] = await pool.query('SELECT id, name, city FROM venues ORDER BY city, name');
  return rows;
}

module.exports = { create, createSeats, findId, findAll };
