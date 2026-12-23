const { z } = require('zod');

const id = z.coerce.number().int().positive();
const idParams = z.object({ id });

module.exports = { id, idParams };
