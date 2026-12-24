// Runs EXPLAIN on the app's real repository queries (not copies of them).
require('./env');
const pool = require('../src/db/pool');
const eventRepository = require('../src/repositories/eventRepository');
const eventSeatRepository = require('../src/repositories/eventSeatRepository');
const bookingRepository = require('../src/repositories/bookingRepository');

const originalQuery = pool.query.bind(pool);

// Every query a repository sends now runs as EXPLAIN first
pool.query = async (sql, params) => {
  const [plan] = await originalQuery(`EXPLAIN ${sql}`, params);
  console.table(
    plan.map(({ table, type, key, rows, Extra }) => ({ table, type, key, rows, Extra }))
  );
  return originalQuery(sql, params);
};

async function explain(title, work) {
  console.log(`\n${title}`);
  await work();
}

async function main() {
  const from = new Date();
  const cursor = { startsAt: new Date(Date.now() + 500 * 60 * 60 * 1000), id: 1500 };
  const seatIds = [100001, 100002, 100003];
  const [[{ eventId }]] = await originalQuery(
    'SELECT event_id AS eventId FROM event_seats WHERE id = ?', [seatIds[0]]
  );

  await explain('1. Event list, first page', () => eventRepository.findPage({ from, limit: 11 }));
  await explain('2. Event list, page after a cursor', () => eventRepository.findPage({ cursor, limit: 11 }));
  await explain('3. Event list, one city', () => eventRepository.findPage({ from, city: 'City 5', limit: 11 }));
  await explain('3b. Event list, one category', () => eventRepository.findPage({ from, category: 'music', limit: 11 }));
  await explain('4. Seat map', () => eventSeatRepository.findSeatMap(eventId));
  await explain('5. Lock seats (FOR UPDATE)', () => eventSeatRepository.lockByIds(pool, eventId, seatIds));
  await explain('6. Find expired holds', () => eventSeatRepository.findExpiredBookingIds(100));
  await explain('7. My bookings', () => bookingRepository.findByUser(500, 50));
}

main()
  .catch((err) => {
    console.error('Explain failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
