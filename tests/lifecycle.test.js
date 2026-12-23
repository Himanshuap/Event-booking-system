const { setTimeout: sleep } = require('timers/promises');
const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/db/pool');
const bookingService = require('../src/services/bookingService');
const startExpiryJob = require('../src/jobs/expiryJob');
const { createUsers, createEventWithSeats, get, post } = require('./helpers');

let token;
let other;
let eventId;
let seatIds;
beforeEach(async () => {
  [token, other] = await createUsers(2);
  ({ eventId, seatIds } = await createEventWithSeats());
});

const hold = (ids = [seatIds[0]], key) => post('/api/bookings', token, { eventId, seatIds: ids }, key);
const expireHolds = () =>
  pool.query("UPDATE event_seats SET held_until = NOW(3) - INTERVAL 1 SECOND WHERE status = 'HELD'");
const seatStatus = async (index = 0) =>
  (await get(`/api/events/${eventId}/seats`)).body.seats[index].status;
const bookings = async () => (await get('/api/bookings', token)).body.bookings;
const statuses = (responses) => responses.map((r) => r.status).sort();

test('hold, then pay: the booking is CONFIRMED and the seat BOOKED', async () => {
  const held = (await hold([seatIds[1], seatIds[0]])).body.booking;
  expect(held).toMatchObject({ status: 'HELD', seats: 'A1, A2', totalPaise: 100000, event: 'Show' });
  const minutesLeft = (new Date(held.heldUntil) - Date.now()) / 60000;
  expect(minutesLeft).toBeGreaterThan(9.5);
  expect(minutesLeft).toBeLessThan(10.5);

  const paid = await post(`/api/bookings/${held.id}/pay`, token);
  expect(paid.status).toBe(200);
  expect(paid.body.booking).toMatchObject({ status: 'CONFIRMED', heldUntil: null });
  expect(await seatStatus()).toBe('BOOKED');
});

test('paying an expired hold fails, even if the job has not run', async () => {
  const { id } = (await hold()).body.booking;
  await expireHolds();
  expect((await post(`/api/bookings/${id}/pay`, token)).status).toBe(409);
  expect((await bookings())[0].status).toBe('HELD');

  expect(await bookingService.releaseExpiredHolds()).toBe(1);
  expect((await bookings())[0]).toMatchObject({ status: 'EXPIRED', heldUntil: null });
  expect(await seatStatus()).toBe('AVAILABLE');
});

test('active holds and paid bookings are not released', async () => {
  const { id } = (await hold()).body.booking;
  await post(`/api/bookings/${id}/pay`, token);
  await hold([seatIds[1]]);
  expect(await bookingService.releaseExpiredHolds()).toBe(0);
  expect(await seatStatus(0)).toBe('BOOKED');
  expect(await seatStatus(1)).toBe('HELD');
});

test('the BullMQ job releases expired holds by itself', async () => {
  await hold();
  await expireHolds();
  const stop = await startExpiryJob({ everyMs: 200 });
  try {
    for (let i = 0; i < 50 && (await seatStatus()) !== 'AVAILABLE'; i++) await sleep(100);
    expect(await seatStatus()).toBe('AVAILABLE');
    expect((await bookings())[0].status).toBe('EXPIRED');
  } finally {
    await stop();
  }
});

test('cancelling a paid booking frees the seat for someone else and keeps the history', async () => {
  const { id } = (await hold()).body.booking;
  await post(`/api/bookings/${id}/pay`, token);
  expect((await post(`/api/bookings/${id}/cancel`, token)).body.booking.status).toBe('CANCELLED');

  expect((await post('/api/bookings', other, { eventId, seatIds: [seatIds[0]] })).status).toBe(201);
  // The other user's hold must not show up on the old booking
  expect((await bookings())[0]).toMatchObject({ status: 'CANCELLED', seats: 'A1', heldUntil: null });
});

test('only valid moves are allowed', async () => {
  const { id } = (await hold()).body.booking;
  await post(`/api/bookings/${id}/cancel`, token);
  expect((await post(`/api/bookings/${id}/pay`, token)).status).toBe(409);
  expect((await post(`/api/bookings/${id}/cancel`, token)).status).toBe(409);
});

test("another user's booking looks like it does not exist", async () => {
  const { id } = (await hold()).body.booking;
  expect((await post(`/api/bookings/${id}/pay`, other)).status).toBe(404);
  expect((await post(`/api/bookings/${id}/cancel`, other)).status).toBe(404);
  expect((await get('/api/bookings', other)).body.bookings).toEqual([]);
});

test('pay and cancel at the same moment: the booking and seat always agree', async () => {
  for (let i = 0; i < 5; i++) {
    const { id } = (await hold([seatIds[i]])).body.booking;
    await Promise.all([
      post(`/api/bookings/${id}/pay`, token),
      post(`/api/bookings/${id}/cancel`, token),
    ]);
    // Cancel is valid before and after paying, so it always wins in the end
    expect((await bookings())[0].status).toBe('CANCELLED');
    expect(await seatStatus(i)).toBe('AVAILABLE');
  }
});

describe('idempotency', () => {
  test('10 parallel requests with the same key create one booking and get the same answer', async () => {
    const responses = await Promise.all(Array.from({ length: 10 }, () => hold([seatIds[0]], 'key-1')));
    expect(statuses(responses)).toEqual(Array(10).fill(201));
    for (const res of responses) expect(res.body).toEqual(responses[0].body);
    expect(await bookings()).toHaveLength(1);
  });

  test('paying twice with the same key returns the same result; a new key fails', async () => {
    const { id } = (await hold()).body.booking;
    const first = await post(`/api/bookings/${id}/pay`, token, {}, 'pay-1');
    const second = await post(`/api/bookings/${id}/pay`, token, {}, 'pay-1');
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect((await post(`/api/bookings/${id}/pay`, token, {}, 'pay-2')).status).toBe(409);
  });

  test('the same key with a different request is rejected', async () => {
    await hold([seatIds[0]], 'key-1');
    expect((await hold([seatIds[1]], 'key-1')).status).toBe(422);
  });

  test('keys belong to one user', async () => {
    await hold([seatIds[0]], 'key-1');
    const res = await post('/api/bookings', other, { eventId, seatIds: [seatIds[1]] }, 'key-1');
    expect(res.status).toBe(201);
  });

  test('a failed request does not use up the key, and parallel failures stay 409', async () => {
    const first = await post('/api/bookings', other, { eventId, seatIds: [seatIds[0]] });
    const responses = await Promise.all(Array.from({ length: 10 }, () => hold([seatIds[0]], 'key-1')));
    expect(statuses(responses)).toEqual(Array(10).fill(409));

    await post(`/api/bookings/${first.body.booking.id}/cancel`, other);
    expect((await hold([seatIds[0]], 'key-1')).status).toBe(201);
  });

  test('the header is required', async () => {
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ eventId, seatIds: [seatIds[0]] });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('idempotency-key: is required');
  });
});
