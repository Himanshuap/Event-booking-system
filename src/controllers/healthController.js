const healthService = require('../services/healthService');

async function health(req, res) {
  const { ok, ...details } = await healthService.check();
  res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'error', ...details });
}

module.exports = { health };
