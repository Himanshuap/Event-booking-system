// Each Jest worker gets its own database and Redis index, so test files can run in parallel.
const MAX_WORKERS = 4;
const testDbName = (workerId) => `booking_test_${workerId}`;

module.exports = { MAX_WORKERS, testDbName };
