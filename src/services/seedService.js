const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const withTransaction = require('../db/transaction');
const userRepository = require('../repositories/userRepository');
const venueRepository = require('../repositories/venueRepository');
const eventRepository = require('../repositories/eventRepository');
const eventSeatRepository = require('../repositories/eventSeatRepository');
const { buildSeats } = require('./venueService');

const SECTIONS = [
  { category: 'VIP', pricePaise: 250000, rows: ['A', 'B'], seatsPerRow: 12 },
  { category: 'Regular', pricePaise: 80000, rows: ['C', 'D', 'E', 'F', 'G', 'H'], seatsPerRow: 12 },
];
const MUMBAI = { name: 'Harbour Hall', city: 'Mumbai' };
const DELHI = { name: 'Garden Theatre', city: 'Delhi' };
const EVENTS = [
  { venue: MUMBAI, name: 'Indie Music Night', inDays: 30 },
  { venue: DELHI, name: 'Stand-up Comedy Evening', inDays: 60 },
  { venue: MUMBAI, name: 'Classical Concert', inDays: 90 },
];

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

async function saveAdmin({ email, password }, db = pool) {
  const passwordHash = await bcrypt.hash(password, 10);
  await userRepository.saveAdmin(db, { email: email.trim().toLowerCase(), passwordHash });
}

async function findOrCreateVenue(db, venue) {
  const existingId = await venueRepository.findId(db, venue);
  if (existingId) return existingId;
  const id = await venueRepository.create(db, venue);
  await venueRepository.createSeats(db, id, buildSeats(SECTIONS));
  return id;
}

// Creates the admin and demo events, only if there are no events. Safe to run at every start:
// one transaction, so a crash halfway leaves nothing behind and the next start tries again.
async function seedIfEmpty(admin) {
  if (await eventRepository.hasAny()) return false;

  await withTransaction(async (connection) => {
    await saveAdmin(admin, connection);
    for (const { venue, name, inDays } of EVENTS) {
      const venueId = await findOrCreateVenue(connection, venue);
      const eventId = await eventRepository.create(connection, {
        venueId, name, startsAt: daysFromNow(inDays),
      });
      await eventSeatRepository.createForEvent(connection, eventId, venueId);
    }
  });
  return true;
}

module.exports = { saveAdmin, seedIfEmpty };
