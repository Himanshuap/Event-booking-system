// Recreates booking_test_bench with enough rows for realistic EXPLAIN and load test results.
require('./env');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');
const migrate = require('../src/db/migrate');

const numbers = (count) =>
  `WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < ${count})`;

const steps = [
  ['1,000 users', `INSERT INTO users (name, email, password_hash)
    ${numbers(1000)} SELECT CONCAT('User ', i), CONCAT('bench', i, '@example.com'), 'x' FROM n`],
  ['100 venues in 20 cities', `INSERT INTO venues (name, city)
    ${numbers(100)} SELECT CONCAT('Venue ', i), CONCAT('City ', i % 20) FROM n`],
  ['10,000 seats', `INSERT INTO seats (venue_id, row_label, seat_number, category, price_paise)
    ${numbers(100)} SELECT v.id, CHAR(65 + (i - 1) DIV 10), (i - 1) % 10 + 1, 'Regular', 50000
    FROM venues v JOIN n`],
  // Half in the past, like a real system. If every event is upcoming, MySQL prefers a full table scan.
  ['2,000 events', `INSERT INTO events (venue_id, name, category, starts_at)
    ${numbers(2000)} SELECT 1 + i % 100, CONCAT('Event ', i),
      ELT(1 + i % 5, 'music', 'comedy', 'tech', 'sports', 'theatre'), NOW() + INTERVAL i - 1000 HOUR FROM n`],
  ['200,000 event_seats', `INSERT INTO event_seats (event_id, seat_id)
    SELECT e.id, s.id FROM events e JOIN seats s ON s.venue_id = e.venue_id`],
  ['20,000 bookings', `INSERT INTO bookings (id, user_id, event_id, status)
    SELECT id, 1 + id % 1000, event_id, IF(id <= 50, 'HELD', 'CONFIRMED')
    FROM event_seats ORDER BY id LIMIT 20000`],
  ['20,000 booking_seats', `INSERT INTO booking_seats (booking_id, event_seat_id, price_paise)
    SELECT id, id, 50000 FROM bookings`],
  ['20,000 taken seats (50 of them expired holds)', `UPDATE event_seats es JOIN bookings b ON b.id = es.id
    SET es.booking_id = b.id, es.status = IF(b.status = 'HELD', 'HELD', 'BOOKED'),
        es.held_until = IF(b.status = 'HELD', NOW(3), NULL)`],
  // The event for k6: 500 free seats, in its own city so k6 can find it
  ['k6 venue', "INSERT INTO venues (name, city) VALUES ('Load Test Arena', 'Loadtown')"],
  ['500 k6 seats', `INSERT INTO seats (venue_id, row_label, seat_number, category, price_paise)
    ${numbers(500)} SELECT v.id, CHAR(65 + (i - 1) DIV 25), (i - 1) % 25 + 1, 'Regular', 50000
    FROM venues v JOIN n WHERE v.city = 'Loadtown'`],
  ['k6 event', `INSERT INTO events (venue_id, name, starts_at)
    SELECT id, 'Load Test', NOW() + INTERVAL 30 DAY FROM venues WHERE city = 'Loadtown'`],
  ['500 k6 event_seats', `INSERT INTO event_seats (event_id, seat_id)
    SELECT e.id, s.id FROM events e JOIN seats s ON s.venue_id = e.venue_id WHERE e.name = 'Load Test'`],
  ['fresh index statistics', 'ANALYZE TABLE users, venues, seats, events, event_seats, bookings, booking_seats'],
];

async function setup() {
  const { database, ...server } = env.db;
  const connection = await mysql.createConnection(server);
  await connection.query('DROP DATABASE IF EXISTS ??', [database]);
  await connection.query('CREATE DATABASE ??', [database]);
  await migrate(env.db);
  await connection.query('USE ??', [database]);
  await connection.query('SET SESSION cte_max_recursion_depth = 10000');
  for (const [label, sql] of steps) {
    await connection.query(sql);
    console.log(`Done: ${label}`);
  }
  await connection.end();
}

setup().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
