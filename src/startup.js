const mysql = require('mysql2/promise');
const env = require('./config/env');
const migrate = require('./db/migrate');
const seedService = require('./services/seedService');

const LOCK_NAME = 'event-booking-startup';
const LOCK_WAIT_SECONDS = 60;

// Runs before the server accepts requests. During a deploy two servers can start at the same
// time, so a named database lock lets only one of them do this; the other then finds it done.
async function prepareDatabase() {
  const connection = await mysql.createConnection(env.db);
  try {
    const [[{ locked }]] = await connection.query('SELECT GET_LOCK(?, ?) AS locked', [
      LOCK_NAME,
      LOCK_WAIT_SECONDS,
    ]);
    if (locked !== 1) throw new Error('Could not get the startup lock');

    const ran = await migrate(env.db);
    if (ran.length > 0) console.log(`Migrations: ${ran.join(', ')}`);

    if (!env.adminEmail || !env.adminPassword) {
      console.warn('ADMIN_EMAIL or ADMIN_PASSWORD is not set, skipping the demo data');
      return;
    }
    const seeded = await seedService.seedIfEmpty({
      email: env.adminEmail,
      password: env.adminPassword,
    });
    if (seeded) console.log('Created the admin and demo events');
  } finally {
    await connection.end(); // also releases the lock
  }
}

module.exports = prepareDatabase;
