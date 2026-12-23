// Creates (or updates) the admin from .env, and demo events if there are none.
const bcrypt = require('bcryptjs');
require('../src/config/env');
const pool = require('../src/db/pool');
const venueService = require('../src/services/venueService');
const eventService = require('../src/services/eventService');

const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

async function seed() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');

  await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', ?, ?, 'admin') AS new
     ON DUPLICATE KEY UPDATE password_hash = new.password_hash, role = 'admin'`,
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]
  );
  console.log('Admin ready');

  const [[{ count }]] = await pool.query('SELECT COUNT(*) AS count FROM events');
  if (count > 0) return console.log('Events already exist, skipping demo data');

  const sections = [
    { category: 'VIP', pricePaise: 250000, rows: ['A', 'B'], seatsPerRow: 12 },
    { category: 'Regular', pricePaise: 80000, rows: ['C', 'D', 'E', 'F', 'G', 'H'], seatsPerRow: 12 },
  ];
  const mumbai = await venueService.createVenue({ name: 'Harbour Hall', city: 'Mumbai', sections });
  const delhi = await venueService.createVenue({ name: 'Garden Theatre', city: 'Delhi', sections });

  await eventService.createEvent({ venueId: mumbai.id, name: 'Indie Music Night', startsAt: daysFromNow(14) });
  await eventService.createEvent({ venueId: delhi.id, name: 'Stand-up Comedy Evening', startsAt: daysFromNow(21) });
  await eventService.createEvent({ venueId: mumbai.id, name: 'Classical Concert', startsAt: daysFromNow(30) });
  console.log('Demo venues and events created');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
