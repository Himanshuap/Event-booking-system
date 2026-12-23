const env = require('../src/config/env');
const migrate = require('../src/db/migrate');

migrate(env.db)
  .then((ran) => console.log(ran.length ? `Ran: ${ran.join(', ')}` : 'Nothing to migrate'))
  .catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
  });
