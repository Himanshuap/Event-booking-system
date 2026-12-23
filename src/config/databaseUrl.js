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
    // verifyIdentity also checks the host name in the certificate; mysql2 does not do that by default
    ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true, verifyIdentity: true },
  };
}

module.exports = parseDatabaseUrl;
