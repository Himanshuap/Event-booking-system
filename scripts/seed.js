// Creates the admin from .env (or resets its password), and adds missing demo events.
const env = require('../src/config/env');
const pool = require('../src/db/pool');
const redis = require('../src/db/redis');
const seedService = require('../src/services/seedService');

async function seed() {
  const admin = { email: env.adminEmail, password: env.adminPassword };
  if (!admin.email || !admin.password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');

  await seedService.saveAdmin(admin);
  console.log('Admin ready');
  const added = await seedService.seedDemoEvents(admin);
  console.log(`Added ${added} demo events`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => {
    redis.disconnect();
    return pool.end();
  });
