const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const MIGRATIONS_DIR = path.join(__dirname, '../../migrations');

// Runs every .sql file that has not run yet, in number order.
async function migrate(dbConfig) {
  // multipleStatements is on only here, never on the app's pool: it would make SQL injection worse
  const connection = await mysql.createConnection({ ...dbConfig, multipleStatements: true });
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
      await connection.query(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
      await connection.query('INSERT INTO migrations (name) VALUES (?)', [file]);
    }
    return pending;
  } finally {
    await connection.end();
  }
}

module.exports = migrate;
