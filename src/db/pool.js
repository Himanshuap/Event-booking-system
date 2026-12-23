const mysql = require('mysql2/promise');
const env = require('../config/env');

// All dates are stored and read as UTC
const pool = mysql.createPool({ ...env.db, connectionLimit: 20, timezone: 'Z' });

pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

module.exports = pool;
