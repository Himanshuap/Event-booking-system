const crypto = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/db/pool');
const authService = require('../src/services/authService');
const venueService = require('../src/services/venueService');
const eventService = require('../src/services/eventService');

const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

// Inserts directly (no bcrypt), so creating 100 users is fast. Returns their tokens.
async function createUsers(count, role = 'user') {
  const rows = Array.from({ length: count }, (_, i) => [`U${i}`, `${role}${i}@example.com`, 'x', role]);
  await pool.query('INSERT INTO users (name, email, password_hash, role) VALUES ?', [rows]);
  const [users] = await pool.query('SELECT id, role FROM users WHERE role = ? ORDER BY id', [role]);
  return users.map((user) => authService.createToken(user));
}

const createVenue = (overrides = {}) =>
  venueService.createVenue({
    name: 'Hall',
    city: 'Mumbai',
    sections: [{ category: 'Regular', pricePaise: 50000, rows: ['A', 'B'], seatsPerRow: 5 }],
    ...overrides,
  });

// One venue with 10 seats and one event. Returns the event id and its event_seats ids.
async function createEventWithSeats() {
  const venue = await createVenue();
  const event = await eventService.createEvent({ venueId: venue.id, name: 'Show', startsAt: inDays(5) });
  const { seats } = JSON.parse(await eventService.getSeatMapJson(event.id));
  return { eventId: event.id, seatIds: seats.map((seat) => seat.id) };
}

const get = (url, token) => {
  const req = request(app).get(url);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

// Sends a new Idempotency-Key each time, unless the test passes its own
const post = (url, token, body = {}, key = crypto.randomUUID()) => {
  const req = request(app).post(url).set('Idempotency-Key', key).send(body);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

module.exports = { inDays, createUsers, createVenue, createEventWithSeats, get, post };
