// TLS settings for a hosted database.
// verifyIdentity also checks the host name in the certificate; mysql2 does not do that by default
const TLS = { minVersion: 'TLSv1.2', rejectUnauthorized: true, verifyIdentity: true };

// Turns mysql://user:pass@host:4000/booking into mysql2 options, with TLS always on.
// (new URL + decodeURIComponent, because passwords may contain encoded characters)
function parseDatabaseUrl(databaseUrl) {
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    // Not the original error: it could print the password in the logs
    throw new Error('DATABASE_URL is not a valid URL');
  }
  const database = url.pathname.slice(1);
  if (url.protocol !== 'mysql:' || !url.hostname || !url.username || !database) {
    throw new Error('DATABASE_URL must look like mysql://user:password@host:4000/database');
  }
  return {
    host: url.hostname,
    port: Number(url.port || 4000),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
    ssl: TLS,
  };
}

// Turns the separate DB_* variables into mysql2 options. TLS is on only with DB_SSL=true.
function parseDbVariables(variables) {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL } = variables;
  // A typo like DB_SSL=yes must not silently mean "no TLS"
  if (DB_SSL && !['true', 'false'].includes(DB_SSL)) {
    throw new Error('DB_SSL must be true or false');
  }
  const config = {
    host: DB_HOST,
    port: Number(DB_PORT || 3306),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
  };
  if (DB_SSL === 'true') config.ssl = TLS;
  return config;
}

module.exports = { parseDatabaseUrl, parseDbVariables };
