const mysql = require('mysql2/promise');
const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const { parseDatabaseUrl, parseDbVariables } = require('../src/config/database');
const migrate = require('../src/db/migrate');
const pool = require('../src/db/pool');
const eventSeatRepository = require('../src/repositories/eventSeatRepository');
const healthRepository = require('../src/repositories/healthRepository');
const prepareDatabase = require('../src/startup');
const seedService = require('../src/services/seedService');
const { EVENTS } = require('../src/services/demoData');
const { createUsers, createVenue, inDays, get, post } = require('./helpers');
const eventService = require('../src/services/eventService');

afterEach(() => jest.restoreAllMocks());

describe('DATABASE_URL', () => {
  test('is parsed, with TLS and certificate checks on', () => {
    expect(parseDatabaseUrl('mysql://abc.root:p%40ss%2Fword@db.example.com:4000/booking')).toEqual({
      host: 'db.example.com', port: 4000, user: 'abc.root', password: 'p@ss/word', database: 'booking',
      ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true, verifyIdentity: true },
    });
  });

  test.each(['nonsense', 'postgres://u:secret@h/db', 'mysql://u:secret@h:4000'])(
    'a wrong URL gives an error without the password: %s',
    (url) => {
      expect(() => parseDatabaseUrl(url)).toThrow(/^DATABASE_URL (?!.*secret)/);
    }
  );

  test('the tests never use it', () => {
    expect(env.db.database).toMatch(/^booking_test_/);
  });
});

describe('DB_* variables', () => {
  const variables = {
    DB_HOST: 'db.example.com', DB_PORT: '4000', DB_USER: 'abc.root', DB_PASSWORD: 'p@ss/%41', DB_NAME: 'booking',
  };
  const expected = {
    host: 'db.example.com', port: 4000, user: 'abc.root', password: 'p@ss/%41', database: 'booking',
  };

  test('DB_SSL=true gives the same TLS settings as DATABASE_URL', () => {
    const { ssl } = parseDatabaseUrl('mysql://u:p@h:4000/booking');
    expect(parseDbVariables({ ...variables, DB_SSL: 'true' })).toEqual({ ...expected, ssl });
  });

  test.each([undefined, '', 'false'])('no TLS for local MySQL: DB_SSL=%s', (DB_SSL) => {
    expect(parseDbVariables({ ...variables, DB_SSL })).toEqual(expected);
  });

  test('a typo in DB_SSL is an error, not a connection without TLS', () => {
    expect(() => parseDbVariables({ ...variables, DB_SSL: 'yes' })).toThrow('DB_SSL must be');
  });
});

describe('startup', () => {
  const original = { adminEmail: env.adminEmail, adminPassword: env.adminPassword };
  const admin = { email: 'boss@example.com', password: 'first-password' };
  const login = (password) => post('/api/auth/login', null, { email: admin.email, password });
  const count = async (table) =>
    (await pool.query('SELECT COUNT(*) AS total FROM ??', [table]))[0][0].total;

  beforeEach(() => {
    env.adminEmail = admin.email;
    env.adminPassword = admin.password;
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => Object.assign(env, original));

  test('two servers starting together create the admin and demo events once', async () => {
    await Promise.all([prepareDatabase(), prepareDatabase()]);
    expect(await count('users')).toBe(1);
    expect(await count('venues')).toBe(13);
    expect(await count('events')).toBe(EVENTS.length);
    expect(await count('event_seats')).toBe(EVENTS.length * 96);
    expect((await login(admin.password)).body.user.role).toBe('admin');
  });

  test('a restart does not change the admin password or add events', async () => {
    await prepareDatabase();
    env.adminPassword = 'second-password';
    await prepareDatabase();
    expect(await count('events')).toBe(EVENTS.length);
    expect((await login(admin.password)).status).toBe(200);
    expect((await login('second-password')).status).toBe(401);
  });

  test('if seeding fails halfway nothing is left, and the next start works', async () => {
    jest.spyOn(eventSeatRepository, 'createForEvent').mockRejectedValueOnce(new Error('boom'));
    await expect(prepareDatabase()).rejects.toThrow('boom');
    expect(await count('users')).toBe(0);
    expect(await count('venues')).toBe(0);
    await prepareDatabase();
    expect(await count('events')).toBe(EVENTS.length);
  });

  test('a database that already has events gets only the missing ones', async () => {
    const venue = await createVenue({ name: 'Harbour Hall' });
    await eventService.createEvent({ venueId: venue.id, name: 'Indie Music Night', startsAt: inDays(12) });
    await createUsers(1);

    expect(await seedService.seedDemoEvents(admin)).toBe(EVENTS.length - 1);
    expect(await seedService.seedDemoEvents(admin)).toBe(0);
    expect(await count('users')).toBe(1); // not a first run, so the admin is not touched
  });

  test('a demo event that is over is created again on a new date', async () => {
    await prepareDatabase();
    await pool.query("UPDATE events SET starts_at = '2020-01-01' WHERE name = 'Winter Rock Fest'");
    expect(await seedService.seedDemoEvents(admin)).toBe(1);
    expect(await seedService.seedDemoEvents(admin)).toBe(0);
  });

  test('demo events are all upcoming, on different dates', async () => {
    await prepareDatabase();
    const { events } = (await get('/api/events?limit=50')).body;
    expect(events).toHaveLength(EVENTS.length);
    expect(new Set(events.map((e) => e.startsAt.slice(0, 10))).size).toBe(EVENTS.length);
  });
});

test('a migration that stopped halfway is finished by the next run', async () => {
  const name = `${env.db.database}_half`;
  const connection = await mysql.createConnection(env.db);
  await connection.query('DROP DATABASE IF EXISTS ??', [name]);
  await connection.query('CREATE DATABASE ??', [name]);
  await migrate({ ...env.db, database: name });
  // As if 002 had stopped before its last table, 003 and 004 had never run,
  // and 005 had stopped after its ALTERs
  await connection.query('DROP TABLE ??.booking_seats, ??.idempotency_keys, ??.payments, ??.webhook_events', [
    name, name, name, name,
  ]);
  await connection.query("DELETE FROM ??.migrations WHERE name NOT LIKE '001%'", [name]);

  expect(await migrate({ ...env.db, database: name })).toHaveLength(4);
  expect(await migrate({ ...env.db, database: name })).toEqual([]);
  const [tables] = await connection.query('SHOW TABLES FROM ??', [name]);
  expect(tables).toHaveLength(11);
  await connection.query('DROP DATABASE ??', [name]);
  await connection.end();
});

describe('/health', () => {
  test('200 when the database works, 503 when it does not', async () => {
    const ok = await get('/health');
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ status: 'ok', database: 'up', redis: 'up' });

    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(healthRepository, 'ping').mockRejectedValue(new Error('down'));
    expect((await get('/health')).status).toBe(503);
  });
});

test('behind trusted proxies the login limit is per visitor, and cannot be faked', async () => {
  app.set('trust proxy', 'loopback,uniquelocal,172.64.0.0/13');
  try {
    // "<what the visitor sent>, <real visitor>, <Cloudflare>, <Render>"
    const login = (visitor, fake) =>
      request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', `${fake}, ${visitor}, 172.71.1.1, 10.0.0.1`)
        .send({ email: 'a@example.com', password: 'wrong' });
    for (let i = 0; i < 10; i++) expect((await login('203.0.113.1', `1.1.1.${i}`)).status).toBe(401);
    expect((await login('203.0.113.1', '9.9.9.9')).status).toBe(429);
    expect((await login('203.0.113.2', '9.9.9.9')).status).toBe(401);
  } finally {
    app.set('trust proxy', false);
  }
});
