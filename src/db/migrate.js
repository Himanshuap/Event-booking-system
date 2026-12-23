const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const MIGRATIONS_DIR = path.join(__dirname, '../../migrations');

// One statement ends with ; at the end of a line
const splitStatements = (sql) => sql.split(/;[ \t]*(?:\r?\n|$)/).filter((part) => part.trim());

async function runFile(connection, file) {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
  for (const statement of splitStatements(sql)) {
    try {
      await connection.query(statement);
    } catch (err) {
      // CREATE TABLE cannot be rolled back. If an earlier run stopped halfway,
      // skip the tables it already created and continue with the rest.
      if (err.code !== 'ER_TABLE_EXISTS_ERROR') throw err;
    }
  }
}

// Runs every .sql file that has not run yet, in number order.
async function migrate(dbConfig) {
  const connection = await mysql.createConnection(dbConfig);
  try {
    await connection.query(`CREATE TABLE IF NOT EXISTS migrations (
      name VARCHAR(255) PRIMARY KEY,
      run_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    const [rows] = await connection.query('SELECT name FROM migrations');
    const done = new Set(rows.map((row) => row.name));
    const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
    const pending = files.filter((f) => !done.has(f));

    for (const file of pending) {
      await runFile(connection, file);
      await connection.query('INSERT INTO migrations (name) VALUES (?)', [file]);
    }
    return pending;
  } finally {
    await connection.end();
  }
}

module.exports = migrate;
