const pool = require('../db/pool');

async function create(db, { venueId, name, category, startsAt }) {
  const [result] = await db.query(
    'INSERT INTO events (venue_id, name, category, starts_at) VALUES (?, ?, ?, ?)',
    [venueId, name, category, startsAt]
  );
  return result.insertId;
}

// Keyset pagination: continue after the last row seen, instead of OFFSET,
// which reads and throws away every earlier row.
async function findPage({ city, category, from, to, cursor, limit }) {
  const where = ['e.starts_at >= ?'];
  const params = [cursor ? cursor.startsAt : from];

  if (cursor) {
    where.push('(e.starts_at > ? OR e.id > ?)');
    params.push(cursor.startsAt, cursor.id);
  }
  if (to) {
    where.push('e.starts_at < ?');
    params.push(to);
  }
  if (city) {
    where.push('v.city = ?');
    params.push(city);
  }
  if (category) {
    where.push('e.category = ?');
    params.push(category);
  }

  // `where` only contains the fixed strings above; user input always goes through ?
  const [rows] = await pool.query(
    `SELECT e.id, e.name, e.category, e.starts_at AS startsAt, v.name AS venue, v.city,
            (SELECT MIN(s.price_paise) FROM seats s WHERE s.venue_id = v.id) AS fromPaise
     FROM events e
     JOIN venues v ON v.id = e.venue_id
     WHERE ${where.join(' AND ')}
     ORDER BY e.starts_at, e.id
     LIMIT ?`,
    [...params, limit]
  );
  return rows;
}

async function findById(id, db = pool) {
  const [rows] = await db.query(
    `SELECT e.id, e.name, e.category, e.starts_at AS startsAt, v.name AS venue, v.city
     FROM events e
     JOIN venues v ON v.id = e.venue_id
     WHERE e.id = ?`,
    [id]
  );
  return rows[0];
}

async function hasAny() {
  const [rows] = await pool.query('SELECT id FROM events LIMIT 1');
  return rows.length > 0;
}

async function hasUpcoming(db, { venueId, name }) {
  const [rows] = await db.query(
    'SELECT id FROM events WHERE venue_id = ? AND name = ? AND starts_at > UTC_TIMESTAMP() LIMIT 1',
    [venueId, name]
  );
  return rows.length > 0;
}

module.exports = { hasAny, hasUpcoming, create, findPage, findById };
