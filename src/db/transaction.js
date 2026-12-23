const { setTimeout: sleep } = require('timers/promises');
const pool = require('./pool');

const MAX_ATTEMPTS = 5;

async function runOnce(work) {
  const connection = await pool.getConnection();
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

// Runs work(connection) in one transaction: commit if it succeeds, rollback if it throws.
// On a deadlock MySQL rolls back one of the two transactions, so running it again is safe.
// work() may therefore run more than once: it must only touch the database.
async function withTransaction(work) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await runOnce(work);
    } catch (err) {
      if (err.code !== 'ER_LOCK_DEADLOCK' || attempt === MAX_ATTEMPTS) throw err;
      // A short random wait, so the same transactions do not collide again
      await sleep(Math.random() * 20 * attempt);
    }
  }
}

module.exports = withTransaction;
