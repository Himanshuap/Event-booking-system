const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const withTransaction = require('../db/transaction');
const userRepository = require('../repositories/userRepository');
const venueRepository = require('../repositories/venueRepository');
const eventRepository = require('../repositories/eventRepository');
const eventSeatRepository = require('../repositories/eventSeatRepository');
const { buildSeats } = require('./venueService');
const { EVENTS } = require('./demoData');

const DAY_MS = 24 * 60 * 60 * 1000;

// "In 5 days, at 19:30 Indian time"
function startTime({ inDays, time }) {
  const date = new Date(Date.now() + inDays * DAY_MS).toISOString().slice(0, 10);
  return new Date(`${date}T${time}:00+05:30`);
}

async function saveAdmin({ email, password }, db = pool) {
  const passwordHash = await bcrypt.hash(password, 10);
  await userRepository.saveAdmin(db, { email: email.trim().toLowerCase(), passwordHash });
}

async function findOrCreateVenue(db, venue) {
  const existingId = await venueRepository.findId(db, venue);
  if (existingId) return existingId;
  const id = await venueRepository.create(db, venue);
  await venueRepository.createSeats(db, id, buildSeats(venue.sections));
  return id;
}

// Adds the demo events that are missing and returns how many. Safe to run at every start:
// - An event counts as missing if its venue has no upcoming event with that name. So a restart
//   adds nothing, and once a demo event is over the next start creates it again on a new date.
// - One transaction, so a crash halfway leaves nothing behind and the next start tries again.
// - The admin is only created with the first events, so a restart never resets the password.
async function seedDemoEvents(admin) {
  const isFirstRun = !(await eventRepository.hasAny());

  return withTransaction(async (connection) => {
    if (isFirstRun) await saveAdmin(admin, connection);
    let added = 0;
    for (const event of EVENTS) {
      const venueId = await findOrCreateVenue(connection, event.venue);
      const { name, category } = event;
      if (await eventRepository.hasUpcoming(connection, { venueId, name })) continue;

      const eventId = await eventRepository.create(connection, {
        venueId, name, category, startsAt: startTime(event),
      });
      await eventSeatRepository.createForEvent(connection, eventId, venueId);
      added++;
    }
    return added;
  });
}

module.exports = { saveAdmin, seedDemoEvents };
