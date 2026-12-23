const mysql = require('mysql2/promise');
const env = require('../config/env');

const pool = mysql.createPool({
  ...env.db,
  connectionLimit: 20,
  // TiDB Cloud silently drops connections that are idle for 340 s, so close them ourselves
  // after 60 s. mysql2 only does this when maxIdle is lower than connectionLimit.
  maxIdle: 10,
  idleTimeout: 60_000,
  timezone: 'Z', // all dates are stored and read as UTC
});

pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

module.exports = pool;
