// Returns false if this event was already processed.
// If another transaction is processing it right now, the INSERT waits until it finishes.
async function claim(db, { eventId, eventType }) {
  try {
    await db.query('INSERT INTO webhook_events (event_id, event_type) VALUES (?, ?)', [
      eventId,
      eventType,
    ]);
    return true;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return false;
    throw err;
  }
}

module.exports = { claim };
