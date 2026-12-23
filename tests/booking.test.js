const env = require('../src/config/env');
const pool = require('../src/db/pool');
const { createUsers, createEventWithSeats, get, post } = require('./helpers');

describe.each(['pessimistic', 'optimistic'])('%s locking', (strategy) => {
  const original = env.lockStrategy;
  beforeEach(() => { env.lockStrategy = strategy; });
  afterEach(() => { env.lockStrategy = original; });

  test('holding seats marks them HELD and stores owner and price', async () => {
    const { eventId, seatIds } = await createEventWithSeats();
    const [token] = await createUsers(1);
    const wanted = [seatIds[1], seatIds[0]];

    const res = await post('/api/bookings', token, { eventId, seatIds: wanted, userId: 999 });
    expect(res.status).toBe(201);

    const { body } = await get(`/api/events/${eventId}/seats`);
    expect(body.seats.map((s) => s.status)).toEqual(['HELD', 'HELD', ...Array(8).fill('AVAILABLE')]);

    // The owner comes from the token, not from the body
    const [[row]] = await pool.query(
      `SELECT u.email, SUM(bs.price_paise) AS total FROM bookings b
       JOIN users u ON u.id = b.user_id JOIN booking_seats bs ON bs.booking_id = b.id
       WHERE b.id = ? GROUP BY u.email`, [res.body.booking.id]
    );
    expect(row.email).toBe('user0@example.com');
    expect(Number(row.total)).toBe(100000);
  });

  test('all or nothing: one taken seat fails the whole booking', async () => {
    const { eventId, seatIds } = await createEventWithSeats();
    const [a, b] = await createUsers(2);
    await post('/api/bookings', a, { eventId, seatIds: [seatIds[1]] });

    expect((await post('/api/bookings', b, { eventId, seatIds: seatIds.slice(0, 3) })).status).toBe(409);
    const { body } = await get(`/api/events/${eventId}/seats`);
    expect(body.seats.filter((s) => s.status === 'HELD')).toHaveLength(1);
  });

  test('a seat that is not part of the event gives 404', async () => {
    const { eventId } = await createEventWithSeats();
    const [token] = await createUsers(1);
    expect((await post('/api/bookings', token, { eventId, seatIds: [999999] })).status).toBe(404);
  });
});

test('booking needs login, valid seats, and an event that has not started', async () => {
  const { eventId, seatIds } = await createEventWithSeats();
  const [token] = await createUsers(1);
  const seat = seatIds[0];
  expect((await post('/api/bookings', null, { eventId, seatIds: [seat] })).status).toBe(401);
  expect((await post('/api/bookings', token, { eventId, seatIds: [] })).status).toBe(400);
  expect((await post('/api/bookings', token, { eventId, seatIds: [seat, seat] })).status).toBe(400);
  expect((await post('/api/bookings', token, { eventId: 999999, seatIds: [seat] })).status).toBe(404);

  await pool.query('UPDATE events SET starts_at = NOW() - INTERVAL 1 HOUR WHERE id = ?', [eventId]);
  expect((await post('/api/bookings', token, { eventId, seatIds: [seat] })).status).toBe(409);
});
