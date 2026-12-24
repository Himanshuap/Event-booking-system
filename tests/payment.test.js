const crypto = require('crypto');
const { setTimeout: sleep } = require('timers/promises');
const { spawnSync } = require('child_process');
const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const pool = require('../src/db/pool');
const bookingService = require('../src/services/bookingService');
const paymentService = require('../src/services/paymentService');
const { createUsers, createEventWithSeats, get, post } = require('./helpers');

const original = { ...env };
let token;
let other;
let eventId;
let seatIds;
let razorpayDown;
let orders; // bodies sent to POST /orders
let refunds; // { url, key, body } sent to POST /payments/:id/refund

// Plays the Razorpay API, so no test ever uses the network
async function fakeRazorpay(url, { method, headers, body }) {
  if (razorpayDown) throw new Error('network down');
  expect(headers.Authorization).toBe(`Basic ${Buffer.from('rzp_test_key:key-secret').toString('base64')}`);
  const path = url.replace('https://api.razorpay.com/v1', '');
  if (path === '/orders') {
    orders.push(JSON.parse(body));
    return Response.json({ id: `order_${crypto.randomUUID()}` });
  }
  if (method === 'POST' && path.endsWith('/refund')) {
    refunds.push({ path, key: headers['X-Refund-Idempotency'], body: JSON.parse(body) });
    return Response.json({ id: 'rfnd_1' });
  }
  throw new Error(`Unexpected call: ${method} ${path}`);
}

beforeEach(async () => {
  Object.assign(env, {
    paymentProvider: 'razorpay',
    razorpayKeyId: 'rzp_test_key',
    razorpayKeySecret: 'key-secret',
    razorpayWebhookSecret: 'webhook-secret',
  });
  razorpayDown = false;
  orders = [];
  refunds = [];
  jest.spyOn(global, 'fetch').mockImplementation(fakeRazorpay);
  [token, other] = await createUsers(2);
  ({ eventId, seatIds } = await createEventWithSeats());
});
afterEach(() => {
  Object.assign(env, original);
  jest.restoreAllMocks();
});

const sign = (text, secret) => crypto.createHmac('sha256', secret).update(text).digest('hex');
const pay = (id, as = token) => post(`/api/bookings/${id}/pay`, as);

// Holds a seat and creates its order: the customer is now looking at the payment popup
async function startPayment(seat = 0) {
  const held = await post('/api/bookings', token, { eventId, seatIds: [seatIds[seat]] });
  const { id } = held.body.booking;
  return { id, ...(await pay(id)).body.checkout };
}

const verify = (orderId, { paymentId = 'pay_1', signature, as = token } = {}) =>
  post('/api/payments/verify', as, {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature ?? sign(`${orderId}|${paymentId}`, 'key-secret'),
  });

function webhook(orderId, { eventId: id = 'evt_1', event = 'payment.captured', signature } = {}) {
  // The spaces matter: the signature must be checked on the raw text, not on parsed JSON
  const body = JSON.stringify(
    { event, payload: { payment: { entity: { id: 'pay_1', order_id: orderId } } } }, null, 2
  );
  const req = request(app)
    .post('/api/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('X-Razorpay-Signature', signature ?? sign(body, 'webhook-secret'));
  return (id ? req.set('X-Razorpay-Event-Id', id) : req).send(body);
}

const booking = async (id) => (await get('/api/bookings', token)).body.bookings.find((b) => b.id === id);
const seatStatus = async (index = 0) => (await get(`/api/events/${eventId}/seats`)).body.seats[index].status;
const payment = async () => (await pool.query('SELECT * FROM payments'))[0][0];
const countEvents = async () => (await pool.query('SELECT COUNT(*) AS n FROM webhook_events'))[0][0].n;
// Every confirmation adds 1 to the seat's version, so this counts confirmations. A hold is 1.
const seatVersion = async () =>
  (await pool.query('SELECT version FROM event_seats WHERE id = ?', [seatIds[0]]))[0][0].version;
const expireHolds = () =>
  pool.query("UPDATE event_seats SET held_until = NOW(3) - INTERVAL 1 SECOND WHERE status = 'HELD'");
// The refund runs after the answer was sent, so wait for it
async function waitForStatus(status) {
  for (let i = 0; i < 50 && (await payment()).status !== status; i++) await sleep(20);
  expect((await payment()).status).toBe(status);
}

describe('creating the order', () => {
  test('uses the amount from the database, and does not confirm the booking', async () => {
    const held = await post('/api/bookings', token, { eventId, seatIds: seatIds.slice(0, 2) });
    const { id } = held.body.booking;
    const res = await post(`/api/bookings/${id}/pay`, token, { amount: 1, amountPaise: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      checkout: { keyId: 'rzp_test_key', orderId: expect.any(String), amountPaise: 100000, currency: 'INR' },
    });
    expect(orders).toMatchObject([{ amount: 100000, currency: 'INR', payment: { capture: 'automatic' } }]);
    expect((await booking(id)).status).toBe('HELD');
    expect(await payment()).toMatchObject({ status: 'CREATED', amount_paise: 100000 });
  });

  test('paying again reuses the order', async () => {
    const { id, orderId } = await startPayment();
    expect((await pay(id)).body.checkout.orderId).toBe(orderId);
    expect(orders).toHaveLength(1);
  });

  test('parallel requests all get the same order', async () => {
    const held = await post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] });
    const responses = await Promise.all(Array.from({ length: 5 }, () => pay(held.body.booking.id)));
    expect(new Set(responses.map((r) => r.body.checkout.orderId)).size).toBe(1);
  });

  test('only for your own booking that is still held', async () => {
    const { id } = await startPayment();
    expect((await pay(id, other)).status).toBe(404);
    await expireHolds();
    expect((await pay(id)).status).toBe(409);
  });

  test('a booking below ₹1 is refused', async () => {
    await pool.query('UPDATE seats SET price_paise = 99');
    const held = await post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] });
    expect((await pay(held.body.booking.id)).status).toBe(409);
    expect(orders).toHaveLength(0);
  });

  test('if Razorpay is down the booking stays held and paying again works', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    razorpayDown = true;
    const held = await post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] });
    const failed = await pay(held.body.booking.id);
    expect(failed.status).toBe(502);
    expect(failed.body.error).toBe('Payment is not available right now, please try again');
    razorpayDown = false;
    expect((await pay(held.body.booking.id)).status).toBe(200);
  });
});

describe('verify', () => {
  test('a valid signature confirms the booking; repeating it changes nothing', async () => {
    const { id, orderId } = await startPayment();
    for (let i = 0; i < 2; i++) {
      const res = await verify(orderId);
      expect(res.status).toBe(200);
      expect(res.body.booking).toMatchObject({ id, status: 'CONFIRMED' });
    }
    expect(await seatStatus()).toBe('BOOKED');
    expect(await seatVersion()).toBe(2);
    expect(await payment()).toMatchObject({ status: 'PAID', razorpay_payment_id: 'pay_1' });
  });

  test('a wrong signature is rejected', async () => {
    const { id, orderId } = await startPayment();
    const forOtherPayment = sign(`${orderId}|pay_2`, 'key-secret');
    const withOtherSecret = sign(`${orderId}|pay_1`, 'wrong');
    for (const signature of [forOtherPayment, withOtherSecret, 'short', 'é'.repeat(32)]) {
      expect((await verify(orderId, { signature })).status).toBe(400);
    }
    expect((await booking(id)).status).toBe('HELD');
    expect((await payment()).status).toBe('CREATED');
  });

  test("needs a login, your own order and all fields", async () => {
    const { orderId } = await startPayment();
    expect((await verify(orderId, { as: null })).status).toBe(401);
    expect((await verify(orderId, { as: other })).status).toBe(404);
    expect((await verify('order_unknown')).status).toBe(404);
    expect((await post('/api/payments/verify', token, {})).status).toBe(400);
  });
});

describe('webhook', () => {
  test.each(['payment.captured', 'order.paid'])('%s confirms the booking', async (event) => {
    const { id, orderId } = await startPayment();
    expect((await webhook(orderId, { event })).status).toBe(200);
    expect((await booking(id)).status).toBe('CONFIRMED');
    expect(await seatStatus()).toBe('BOOKED');
  });

  test('a wrong or missing signature is rejected', async () => {
    const { id, orderId } = await startPayment();
    expect((await webhook(orderId, { signature: 'a'.repeat(64) })).status).toBe(400);
    const unsigned = await request(app).post('/api/webhooks/razorpay').send({ event: 'order.paid' });
    expect(unsigned.status).toBe(400);
    expect((await request(app).post('/api/webhooks/razorpay')).status).toBe(400); // no body
    expect((await booking(id)).status).toBe('HELD');
    expect(await countEvents()).toBe(0);
  });

  test('the event id is required', async () => {
    const { orderId } = await startPayment();
    expect((await webhook(orderId, { eventId: null })).status).toBe(400);
  });

  test('the same event sent 10 times in parallel is processed once', async () => {
    const { orderId } = await startPayment();
    const responses = await Promise.all(Array.from({ length: 10 }, () => webhook(orderId)));
    for (const res of responses) expect(res.status).toBe(200);
    expect(await countEvents()).toBe(1);
    expect(await seatVersion()).toBe(2);
  });

  test('if processing fails, the event is not used up and the next delivery works', async () => {
    const { id, orderId } = await startPayment();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(bookingService, 'confirmLockedBooking').mockRejectedValueOnce(new Error('boom'));
    expect((await webhook(orderId)).status).toBe(500);
    expect(await countEvents()).toBe(0);
    expect((await webhook(orderId)).status).toBe(200);
    expect((await booking(id)).status).toBe('CONFIRMED');
  });

  test('other events and unknown orders are accepted and ignored', async () => {
    const { id, orderId } = await startPayment();
    expect((await webhook(orderId, { event: 'payment.failed' })).status).toBe(200);
    expect((await webhook('order_of_another_app')).status).toBe(200);
    expect((await booking(id)).status).toBe('HELD');
  });
});

test('verify and both webhooks at the same moment confirm the booking exactly once', async () => {
  for (let seat = 0; seat < 5; seat++) {
    const { id, orderId } = await startPayment(seat);
    const responses = await Promise.all([
      verify(orderId),
      webhook(orderId, { eventId: `captured-${seat}` }),
      webhook(orderId, { eventId: `paid-${seat}`, event: 'order.paid' }),
    ]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect((await booking(id)).status).toBe('CONFIRMED');
  }
  const [rows] = await pool.query("SELECT version FROM event_seats WHERE status = 'BOOKED'");
  expect(rows.map((row) => row.version)).toEqual([2, 2, 2, 2, 2]);
  expect(refunds).toHaveLength(0);
});

describe('late payment', () => {
  test('after the hold expired: refunded once, even if verify and the webhook both report it', async () => {
    const { id, orderId } = await startPayment();
    await expireHolds(); // the background job has not run yet
    const [verified, hooked] = await Promise.all([verify(orderId), webhook(orderId)]);
    expect(verified.status).toBe(409);
    expect(verified.body.error).toMatch(/full refund/);
    expect(hooked.status).toBe(200);

    await waitForStatus('REFUNDED');
    expect((await payment()).razorpay_refund_id).toBe('rfnd_1');
    expect(refunds).toEqual([
      { path: '/payments/pay_1/refund', key: 'refund_pay_1', body: { amount: 50000, speed: 'normal' } },
    ]);
    expect((await booking(id)).status).toBe('HELD');
    expect(await bookingService.releaseExpiredHolds()).toBe(1);
  });

  test('after someone else took the seat: refunded, and the other booking is not touched', async () => {
    const { id, orderId } = await startPayment();
    await expireHolds();
    await bookingService.releaseExpiredHolds();
    expect((await post('/api/bookings', other, { eventId, seatIds: [seatIds[0]] })).status).toBe(201);

    await webhook(orderId);
    await waitForStatus('REFUNDED');
    expect((await booking(id)).status).toBe('EXPIRED');
    expect(await seatStatus()).toBe('HELD');
  });

  test('after the customer cancelled: refunded', async () => {
    const { id, orderId } = await startPayment();
    await post(`/api/bookings/${id}/cancel`, token);
    await webhook(orderId);
    await waitForStatus('REFUNDED');
    expect((await booking(id)).status).toBe('CANCELLED');
  });

  test('a failed refund does not fail the webhook, and is tried again later', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { orderId } = await startPayment();
    await expireHolds();
    razorpayDown = true;
    expect((await webhook(orderId)).status).toBe(200);
    for (let i = 0; i < 50 && console.error.mock.calls.length === 0; i++) await sleep(20);
    expect(console.error).toHaveBeenCalled();
    expect((await payment()).status).toBe('REFUND_PENDING');

    razorpayDown = false;
    await sleep(50); // let the failed attempt finish its last query
    await pool.query('UPDATE payments SET updated_at = NOW() - INTERVAL 2 MINUTE');
    await paymentService.retryRefunds();
    expect((await payment()).status).toBe('REFUNDED');
    expect(refunds).toHaveLength(1);
  });

  test('a payment that was already refunded in the dashboard is marked as refunded', async () => {
    const { orderId } = await startPayment();
    await expireHolds();
    fetch.mockImplementation(async (url, { method }) =>
      method === 'POST'
        ? Response.json({ error: { description: 'already refunded' } }, { status: 400 })
        : Response.json({ id: 'pay_1', status: 'refunded' })
    );
    await webhook(orderId);
    await waitForStatus('REFUNDED');
  });
});

test('if Razorpay rejects the keys, the reason is logged but not shown to the customer', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  fetch.mockImplementation(async () =>
    Response.json({ error: { description: 'Authentication failed' } }, { status: 401 })
  );
  const held = await post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] });
  const res = await pay(held.body.booking.id);
  expect(res.status).toBe(502);
  expect(res.body.error).toBe('Payment is not available right now, please try again');
  expect(log.mock.calls[0][0].message).toContain('401 Authentication failed');
});

describe('PAYMENT_PROVIDER', () => {
  test('with mock, /verify and the webhook do not exist and Razorpay is never called', async () => {
    env.paymentProvider = 'mock';
    const held = await post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] });
    expect((await pay(held.body.booking.id)).body.booking.status).toBe('CONFIRMED');
    expect((await verify('order_1')).status).toBe(404);
    expect((await webhook('order_1')).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  // The settings are read when the app starts, so each case needs its own process
  test.each([
    [{ PAYMENT_PROVIDER: 'paypal' }, 'PAYMENT_PROVIDER must be mock or razorpay'],
    [{ PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_SECRET: '' }, 'RAZORPAY_KEY_SECRET'],
    [{ PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: 'rzp_live_1' }, 'must be a test key'],
    [{ PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_ID: 'rzp_test_...' }, 'still a placeholder'],
    [{ PAYMENT_PROVIDER: 'razorpay', RAZORPAY_KEY_SECRET: 'your key secret' }, 'still a placeholder'],
  ])('the app does not start with %j', (settings, message) => {
    const result = spawnSync(process.execPath, ['-e', "require('./src/config/env')"], {
      encoding: 'utf8',
      env: {
        ...process.env,
        RAZORPAY_KEY_ID: 'rzp_test_1', RAZORPAY_KEY_SECRET: 's', RAZORPAY_WEBHOOK_SECRET: 'w',
        ...settings,
      },
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(message);
  });
});
