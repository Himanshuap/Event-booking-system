const app = require('./app');
const env = require('./config/env');
const startExpiryJob = require('./jobs/expiryJob');

app.listen(env.port, (err) => {
  if (err) throw err;
  console.log(`API running on http://localhost:${env.port}`);
});

startExpiryJob().catch((err) => console.error('Could not start the expiry job:', err.message));
