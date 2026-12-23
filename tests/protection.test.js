const pool = require('../src/db/pool');
const redis = require('../src/db/redis');
const bookingService = require('../src/services/bookingService');
const { createUsers, createEventWithSeats, get, post } = require('./helpers');

afterEach(() => jest.restoreAllMocks());

describe('seat map cache', () => {
  let token;
  let eventId;
  let seatIds;
  const firstSeat = async () => (await get(`/api/events/${eventId}/seats`)).body.seats[0].status;

  beforeEach(async () => {
    [token] = await createUsers(1);
    ({ eventId, seatIds } = await createEventWithSeats());
  });

  test('the second read comes from Redis, not MySQL, and the entry expires', async () => {
    await redis.flushdb();
    const query = jest.spyOn(pool, 'query');
    await firstSeat();
    expect(query).toHaveBeenCalledTimes(1);
    await firstSeat();
    expect(query).toHaveBeenCalledTimes(1);
    expect(await redis.ttl(`seat-map:${eventId}`)).toBeGreaterThan(0);
  });

  test('hold, pay, cancel and expire all show up immediately', async () => {
    expect(await firstSeat()).toBe('AVAILABLE');
    const hold = () => post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] });

    const { id } = (await hold()).body.booking;
    expect(await firstSeat()).toBe('HELD');
    await post(`/api/bookings/${id}/pay`, token);
    expect(await firstSeat()).toBe('BOOKED');
    await post(`/api/bookings/${id}/cancel`, token);
    expect(await firstSeat()).toBe('AVAILABLE');

    await hold();
    expect(await firstSeat()).toBe('HELD');
    await pool.query("UPDATE event_seats SET held_until = NOW(3) WHERE status = 'HELD'");
    await bookingService.releaseExpiredHolds();
    expect(await firstSeat()).toBe('AVAILABLE');
  });

  test('if Redis fails, the seat map and booking still work', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(redis, 'get').mockRejectedValue(new Error('down'));
    jest.spyOn(redis, 'set').mockRejectedValue(new Error('down'));
    jest.spyOn(redis, 'del').mockRejectedValue(new Error('down'));
    jest.spyOn(redis, 'multi').mockImplementation(() => { throw new Error('down'); });

    expect((await post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] })).status).toBe(201);
    expect(await firstSeat()).toBe('HELD');
  });
});

describe('rate limits', () => {
  test('the 11th login in a minute from one IP gets 429', async () => {
    const login = () => post('/api/auth/login', null, { email: 'a@example.com', password: 'wrong' });
    for (let i = 0; i < 10; i++) expect((await login()).status).toBe(401);
    const res = await login();
    expect(res.status).toBe(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  test('the booking limit is per user', async () => {
    const [a, b] = await createUsers(2);
    const tryBooking = (token) => post('/api/bookings', token, { eventId: 999999, seatIds: [1] });
    const responses = await Promise.all(Array.from({ length: 25 }, () => tryBooking(a)));
    expect(responses.filter((r) => r.status === 429)).toHaveLength(5);
    expect((await tryBooking(b)).status).toBe(404);
  });
});
