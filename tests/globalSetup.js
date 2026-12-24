process.env.DATABASE_URL = ''; // see env.js
process.env.PAYMENT_PROVIDER = 'mock';
const mysql = require('mysql2/promise');
const env = require('../src/config/env');
const migrate = require('../src/db/migrate');
const { MAX_WORKERS, testDbName } = require('./testDb');

// Recreates the test databases from the migrations, so every run starts clean.
module.exports = async () => {
  if (env.db.ssl) throw new Error('DB_SSL=true means a hosted database. Tests only run on a local one.');
  const { database, ...server } = env.db;
  const workerIds = Array.from({ length: MAX_WORKERS }, (_, i) => i + 1);

  await Promise.all(
    workerIds.map(async (id) => {
      const name = testDbName(id);
      const connection = await mysql.createConnection(server);
      await connection.query('DROP DATABASE IF EXISTS ??', [name]);
      await connection.query('CREATE DATABASE ??', [name]);
      await connection.end();
      await migrate({ ...server, database: name });
    })
  );
};
