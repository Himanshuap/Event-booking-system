const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const pool = require('../src/db/pool');
const userRepository = require('../src/repositories/userRepository');
const { createEventWithSeats, get, post } = require('./helpers');

const user = { name: 'Asha', email: 'asha@example.com', password: 'password123' };
const signup = (body = user) => request(app).post('/api/auth/signup').send(body);
const login = (body) => request(app).post('/api/auth/login').send(body);

test('signup returns a token and stores only a hash', async () => {
  const res = await signup();
  expect(res.status).toBe(201);
  expect(res.body.token).toBeDefined();
  expect(res.body.user).toEqual({ id: expect.any(Number), name: 'Asha', email: user.email, role: 'user' });

  const [[row]] = await pool.query('SELECT password_hash FROM users WHERE email = ?', [user.email]);
  expect(row.password_hash).toMatch(/^\$2/);
});

test('signup cannot choose the admin role', async () => {
  const res = await signup({ ...user, role: 'admin' });
  expect(res.body.user.role).toBe('user');
});

test('parallel signups with one email create one user', async () => {
  const results = await Promise.all([signup(), signup({ ...user, email: 'ASHA@example.com' }), signup()]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
});

test.each([
  ['bad email', { ...user, email: 'nope' }],
  ['short password', { ...user, password: 'short' }],
  ['missing name', { email: user.email, password: user.password }],
])('signup rejects %s', async (_, body) => {
  expect((await signup(body)).status).toBe(400);
});

test('login works, and gives the same error for wrong password and unknown email', async () => {
  await signup();
  expect((await login({ email: user.email, password: user.password })).status).toBe(200);

  const wrongPassword = await login({ email: user.email, password: 'wrong-password' });
  const unknownEmail = await login({ email: 'x@example.com', password: 'wrong-password' });
  expect(wrongPassword.status).toBe(401);
  expect(unknownEmail.status).toBe(401);
  expect(wrongPassword.body).toEqual(unknownEmail.body);
});

test('/me needs a valid token', async () => {
  const { token } = (await signup()).body;
  const me = (value) => request(app).get('/api/auth/me').set('Authorization', `Bearer ${value}`);

  expect((await me(token)).body.user.email).toBe(user.email);
  expect((await request(app).get('/api/auth/me')).status).toBe(401);
  expect((await me('garbage')).status).toBe(401);
  expect((await me(jwt.sign({ role: 'admin' }, 'other-secret', { subject: '1' }))).status).toBe(401);
});

test('a valid token for a deleted user gets 401, not 500', async () => {
  const { eventId, seatIds } = await createEventWithSeats();
  const { token, user: { id } } = (await signup()).body;
  await pool.query('DELETE FROM users WHERE id = ?', [id]);

  const booking = await post('/api/bookings', token, { eventId, seatIds: [seatIds[0]] });
  expect(booking.status).toBe(401);
  expect(booking.body).toEqual({ error: 'Invalid or expired token' });
  expect((await get('/api/auth/me', token)).status).toBe(401);
});

test('a database error while checking the token is a 500, so users are not logged out', async () => {
  const { token } = (await signup()).body;
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const find = jest.spyOn(userRepository, 'findById').mockRejectedValue(new Error('down'));
  const res = await get('/api/auth/me', token);
  find.mockRestore();
  log.mockRestore();
  expect(res.status).toBe(500);
});

test('invalid JSON and unknown routes return JSON errors', async () => {
  const badJson = await request(app).post('/api/auth/login').type('json').send('{oops');
  expect(badJson.status).toBe(400);
  expect((await request(app).get('/api/nope')).body).toEqual({ error: 'Route not found' });
});
