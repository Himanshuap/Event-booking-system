const express = require('express');
const eventController = require('../controllers/eventController');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { idParams } = require('../validation/commonSchemas');
const { createEventSchema, listEventsSchema } = require('../validation/catalogSchemas');

const router = express.Router();

router.get('/', validate({ query: listEventsSchema }), eventController.list);
router.get('/:id', validate({ params: idParams }), eventController.get);
router.get('/:id/seats', validate({ params: idParams }), eventController.seatMap);
router.post(
  '/',
  requireAuth,
  requireAdmin,
  validate({ body: createEventSchema }),
  eventController.create
);

module.exports = router;
