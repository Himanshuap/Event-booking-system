// Express recognises an error handler by its 4 arguments, so `next` must stay.
function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  // Never leak internal details (SQL, stack traces) to the client.
  // publicMessage is set by hand, so it is safe to show.
  const message = status >= 500 ? err.publicMessage || 'Internal server error' : err.message;
  res.status(status).json({ error: message });
}

module.exports = errorHandler;
