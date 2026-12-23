// Returns the new row id, or null if this user already used this key.
// If another transaction is using the key right now, the INSERT waits until it finishes.
async function claim(db, { userId, key, requestHash }) {
  try {
    const [result] = await db.query(
      'INSERT INTO idempotency_keys (user_id, idempotency_key, request_hash) VALUES (?, ?, ?)',
      [userId, key, requestHash]
    );
    return result.insertId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return null;
    throw err;
  }
}

async function find(db, { userId, key }) {
  const [rows] = await db.query(
    `SELECT request_hash AS requestHash, response
     FROM idempotency_keys
     WHERE user_id = ? AND idempotency_key = ?`,
    [userId, key]
  );
  return rows[0];
}

async function saveResponse(db, id, response) {
  await db.query('UPDATE idempotency_keys SET response = ? WHERE id = ?', [
    JSON.stringify(response),
    id,
  ]);
}

module.exports = { claim, find, saveResponse };
