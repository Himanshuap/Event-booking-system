const httpError = require('../utils/httpError');

// validate({ body: schema, params: schema, query: schema })
// The parsed values go to req.valid, because req.query is read-only in Express 5.
function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};
    for (const [part, schema] of Object.entries(schemas)) {
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        const issue = result.error.issues[0];
        const field = issue.path.join('.') || part;
        throw httpError(`${field}: ${issue.message}`, 400);
      }
      req.valid[part] = result.data;
    }
    next();
  };
}

module.exports = validate;
