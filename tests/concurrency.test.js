const crypto = require('crypto');
const http = require('http');
const app = require('../src/app');
const env = require('../src/config/env');
const pool = require('../src/db/pool');
const withTransaction = require('../src/db/transaction');
const { createUsers, createEventWithSeats } = require('./helpers');

// One real HTTP server, so the requests really arrive in parallel
let server;
let url;
beforeAll(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://127.0.0.1:${server.address().port}/api/bookings`;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

async function book(token, eventId, seatIds) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({ eventId, seatIds }),
  });
  await res.arrayBuffer();
  return res.status;
}

const count = (statuses, status) => statuses.filter((s) => s === status).length;

async function rowCount(table) {
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM ??', [table]);
  return total;
}

describe.each(['pessimistic', 'optimistic'])('%s locking', (strategy) => {
  const original = env.lockStrategy;
  beforeEach(() => { env.lockStrategy = strategy; });
  afterEach(() => { env.lockStrategy = original; });

  test('100 parallel requests for 1 seat: exactly 1 success', async () => {
    const { eventId, seatIds } = await createEventWithSeats();
    const tokens = await createUsers(100);

    const statuses = await Promise.all(tokens.map((token) => book(token, eventId, [seatIds[0]])));

    expect(count(statuses, 201)).toBe(1);
    expect(count(statuses, 409)).toBe(99);

    // The database must agree: one booking, one booked seat, changed exactly once
    expect(await rowCount('bookings')).toBe(1);
    expect(await rowCount('booking_seats')).toBe(1);
    const [[booking]] = await pool.query('SELECT id FROM bookings');
    const [[seat]] = await pool.query('SELECT * FROM event_seats WHERE id = ?', [seatIds[0]]);
    expect(seat).toMatchObject({ status: 'HELD', booking_id: booking.id, version: 1 });
  });

  test('overlapping multi-seat bookings in random order: no seat is sold twice, none half-booked', async () => {
    const { eventId, seatIds } = await createEventWithSeats();
    const tokens = await createUsers(60);

    // Neighbouring seats [i, i+1, i+2], half of them sent in reverse order
    const statuses = await Promise.all(
      tokens.map((token, i) => {
        const start = i % 8;
        const wanted = seatIds.slice(start, start + 3);
        return book(token, eventId, i % 2 ? wanted.reverse() : wanted);
      })
    );

    const successes = count(statuses, 201);
    expect(successes).toBeGreaterThanOrEqual(1);
    expect(successes + count(statuses, 409)).toBe(60); // no 500s, so no unhandled deadlocks
    expect(await rowCount('bookings')).toBe(successes);
    expect(await rowCount('booking_seats')).toBe(successes * 3);
    const [[{ held }]] = await pool.query(
      "SELECT COUNT(*) AS held FROM event_seats WHERE status = 'HELD' AND version = 1"
    );
    expect(held).toBe(successes * 3);
  });
});

test('a real deadlock is retried until both transactions succeed', async () => {
  const { seatIds } = await createEventWithSeats();
  let attempts = 0;
  let waiting = 0;
  let open;
  const bothLocked = new Promise((resolve) => { open = resolve; });

  const lockInOrder = (ids) =>
    withTransaction(async (connection) => {
      attempts++;
      await connection.query('UPDATE event_seats SET version = version + 1 WHERE id = ?', [ids[0]]);
      if (++waiting === 2) open();
      await bothLocked;
      await connection.query('UPDATE event_seats SET version = version + 1 WHERE id = ?', [ids[1]]);
    });

  await Promise.all([lockInOrder([seatIds[0], seatIds[1]]), lockInOrder([seatIds[1], seatIds[0]])]);

  expect(attempts).toBe(3); // 2 first tries + 1 retry
  const [rows] = await pool.query('SELECT version FROM event_seats WHERE id IN (?)', [seatIds.slice(0, 2)]);
  expect(rows.map((r) => r.version)).toEqual([2, 2]);
});
