const app = require('./app');
const env = require('./config/env');

app.listen(env.port, (err) => {
  if (err) throw err;
  console.log(`API running on http://localhost:${env.port}`);
});
