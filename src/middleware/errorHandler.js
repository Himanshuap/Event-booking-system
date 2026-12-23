// Express recognises an error handler by its 4 arguments, so `next` must stay.
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  // Never leak internal details (SQL, stack traces) to the client
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
}

module.exports = errorHandler;
