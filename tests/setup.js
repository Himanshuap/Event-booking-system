const { once } = require('events');
const pool = require('../src/db/pool');
const redis = require('../src/db/redis');

beforeAll(async () => {
  if (redis.status !== 'ready') await once(redis, 'ready');
});

beforeEach(async () => {
  // Safety net: this deletes all rows, so it must never point at the dev database
  const [[{ name }]] = await pool.query('SELECT DATABASE() AS name');
  if (!name.startsWith('booking_test_')) throw new Error(`Refusing to clean ${name}`);

  const [tables] = await pool.query(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name <> 'migrations'`
  );
  const connection = await pool.getConnection();
  await connection.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of tables) await connection.query('DELETE FROM ??', [table.name]);
  await connection.query('SET FOREIGN_KEY_CHECKS = 1');
  connection.release();
  await redis.flushdb();
});

afterAll(async () => {
  await pool.end();
  await redis.quit();
});
