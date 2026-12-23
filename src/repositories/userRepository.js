const pool = require('../db/pool');

async function create({ name, email, passwordHash }) {
  const [result] = await pool.query(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
    [name, email, passwordHash]
  );
  return result.insertId;
}

async function findByEmail(email) {
  const [rows] = await pool.query(
    'SELECT id, name, email, password_hash, role FROM users WHERE email = ?',
    [email]
  );
  return rows[0];
}

async function findById(id) {
  const [rows] = await pool.query('SELECT id, name, email, role FROM users WHERE id = ?', [id]);
  return rows[0];
}

// Creates the admin, or gives an existing account the admin role and this password
async function saveAdmin(db, { email, passwordHash }) {
  await db.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', ?, ?, 'admin')
     ON DUPLICATE KEY UPDATE password_hash = ?, role = 'admin'`,
    [email, passwordHash, passwordHash]
  );
}

module.exports = { saveAdmin, create, findByEmail, findById };
