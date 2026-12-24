const pool = require('../src/db/pool');
const eventService = require('../src/services/eventService');
const eventSeatRepository = require('../src/repositories/eventSeatRepository');
const { inDays, createUsers, createVenue, createEventWithSeats, get, post } = require('./helpers');

const venueBody = {
  name: 'Hall',
  city: 'Mumbai',
  sections: [
    { category: 'VIP', pricePaise: 100000, rows: ['A'], seatsPerRow: 3 },
    { category: 'Regular', pricePaise: 50000, rows: ['B', 'C'], seatsPerRow: 4 },
  ],
};

afterEach(() => jest.restoreAllMocks());

test('admin creates a venue and an event with one event_seat per seat', async () => {
  const [admin] = await createUsers(1, 'admin');
  const venue = await post('/api/venues', admin, venueBody);
  expect(venue.status).toBe(201);
  expect(venue.body.venue.seatCount).toBe(11);

  const event = await post('/api/events', admin, {
    venueId: venue.body.venue.id, name: 'Show', startsAt: inDays(3).toISOString(),
  });
  expect(event.status).toBe(201);

  const { body } = await get(`/api/events/${event.body.event.id}/seats`);
  expect(body.seats).toHaveLength(11);
  expect(body.seats[0]).toEqual({
    id: expect.any(Number), row: 'A', number: 1, category: 'VIP', pricePaise: 100000, status: 'AVAILABLE',
  });
});

test('only admins can create venues and events', async () => {
  const [user] = await createUsers(1);
  expect((await post('/api/venues', null, venueBody)).status).toBe(401);
  expect((await post('/api/venues', user, venueBody)).status).toBe(403);
  expect((await post('/api/events', user, {})).status).toBe(403);
});

test('bad input is rejected', async () => {
  const [admin] = await createUsers(1, 'admin');
  const section = venueBody.sections[0];
  const startsAt = inDays(1).toISOString();
  expect((await post('/api/venues', admin, { ...venueBody, sections: [section, section] })).status).toBe(400);
  expect((await post('/api/venues', admin, venueBody)).status).toBe(201);
  expect((await post('/api/venues', admin, venueBody)).status).toBe(409);
  expect((await post('/api/events', admin, { venueId: 999999, name: 'X', startsAt })).status).toBe(404);
  expect((await post('/api/events', admin, { venueId: 1, name: 'X', startsAt: inDays(-1).toISOString() })).status).toBe(400);
  expect((await get('/api/events/abc')).status).toBe(400);
  expect((await get('/api/events/999999')).status).toBe(404);
  expect((await get('/api/events/999999/seats')).status).toBe(404);
  expect((await get('/api/events?cursor=bad')).status).toBe(400);
});

test('if creating the seats fails, the event is rolled back', async () => {
  const venue = await createVenue();
  jest.spyOn(eventSeatRepository, 'createForEvent').mockRejectedValue(new Error('boom'));
  await expect(
    eventService.createEvent({ venueId: venue.id, name: 'Show', startsAt: inDays(1) })
  ).rejects.toThrow('boom');
  const [[{ count }]] = await pool.query('SELECT COUNT(*) AS count FROM events');
  expect(count).toBe(0);
});

test('pagination returns every event once, in order, even with equal start times', async () => {
  const venue = await createVenue();
  const sameTime = inDays(2);
  const ids = [];
  for (const startsAt of [sameTime, sameTime, sameTime, inDays(3), inDays(1)]) {
    ids.push((await eventService.createEvent({ venueId: venue.id, name: 'E', startsAt })).id);
  }

  const seen = [];
  let cursor = '';
  do {
    const { body } = await get(`/api/events?limit=2${cursor && `&cursor=${cursor}`}`);
    seen.push(...body.events.map((e) => e.id));
    cursor = body.nextCursor;
  } while (cursor);

  expect(seen).toEqual([ids[4], ids[0], ids[1], ids[2], ids[3]]);
});

test('events can be filtered by city and date', async () => {
  const mumbai = await createVenue();
  const delhi = await createVenue({ city: 'Delhi' });
  await eventService.createEvent({ venueId: mumbai.id, name: 'M1', startsAt: inDays(1) });
  await eventService.createEvent({ venueId: mumbai.id, name: 'M9', startsAt: inDays(9) });
  await eventService.createEvent({ venueId: delhi.id, name: 'D1', startsAt: inDays(1) });

  const names = async (query) => (await get(`/api/events?${query}`)).body.events.map((e) => e.name);
  expect(await names('city=Mumbai')).toEqual(['M1', 'M9']);
  expect(await names(`city=Mumbai&to=${inDays(5).toISOString()}`)).toEqual(['M1']);
  expect(await names(`from=${inDays(5).toISOString()}`)).toEqual(['M9']);
});

test('events can be filtered by category, also together with a city', async () => {
  const [admin] = await createUsers(1, 'admin');
  const mumbai = await createVenue();
  const delhi = await createVenue({ city: 'Delhi' });
  const create = (venueId, name, category) =>
    post('/api/events', admin, { venueId, name, category, startsAt: inDays(1).toISOString() });
  await create(mumbai.id, 'Mumbai music', 'music');
  await create(delhi.id, 'Delhi music', 'music');
  await create(mumbai.id, 'Mumbai comedy', 'comedy');
  expect((await create(mumbai.id, 'No category')).body.event.category).toBe('other');
  expect((await create(mumbai.id, 'Bad', 'cooking')).status).toBe(400);

  const names = async (query) => (await get(`/api/events?${query}`)).body.events.map((e) => e.name);
  expect(await names('category=music')).toEqual(['Mumbai music', 'Delhi music']);
  expect(await names('category=music&city=Delhi')).toEqual(['Delhi music']);
  expect((await get('/api/events?category=cooking')).status).toBe(400);
});

test('the event list shows the lowest seat price', async () => {
  const [admin] = await createUsers(1, 'admin');
  const venue = await post('/api/venues', admin, venueBody);
  await eventService.createEvent({ venueId: venue.body.venue.id, name: 'Show', startsAt: inDays(1) });
  expect((await get('/api/events')).body.events[0].fromPaise).toBe(50000);
});

test('event details include the venue', async () => {
  const { eventId } = await createEventWithSeats();
  const { body } = await get(`/api/events/${eventId}`);
  expect(body.event).toMatchObject({ id: eventId, name: 'Show', venue: 'Hall', city: 'Mumbai' });
});
