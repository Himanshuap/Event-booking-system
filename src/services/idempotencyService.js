const crypto = require('crypto');
const withTransaction = require('../db/transaction');
const idempotencyRepository = require('../repositories/idempotencyRepository');
const httpError = require('../utils/httpError');

// Runs work(connection) once per (user, key). A repeat gets the saved result back.
// The key, the work and the saved result are in ONE transaction, so if the work fails
// the key is rolled back too, and the client can try again with the same key.
function runOnce({ userId, key, request }, work) {
  const requestHash = crypto.createHash('sha256').update(JSON.stringify(request)).digest('hex');

  return withTransaction(async (connection) => {
    const id = await idempotencyRepository.claim(connection, { userId, key, requestHash });

    if (id === null) {
      const saved = await idempotencyRepository.find(connection, { userId, key });
      if (saved.requestHash !== requestHash) {
        throw httpError('This Idempotency-Key was already used for a different request', 422);
      }
      return saved.response;
    }

    const result = await work(connection);
    await idempotencyRepository.saveResponse(connection, id, result);
    return result;
  });
}

module.exports = { runOnce };
