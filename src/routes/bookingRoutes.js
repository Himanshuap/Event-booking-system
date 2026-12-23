const express = require('express');
const bookingController = require('../controllers/bookingController');
const validate = require('../middleware/validate');
const rateLimit = require('../middleware/rateLimit');
const env = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const { idParams } = require('../validation/commonSchemas');
const { createBookingSchema, idempotencyHeader } = require('../validation/bookingSchemas');

const router = express.Router();

const bookingLimit = rateLimit({
  name: 'booking', limit: env.bookingRateLimit, windowSeconds: 60, keyOf: (req) => req.user.id,
});

router.use(requireAuth);
router.get('/', bookingController.list);
router.post(
  '/',
  bookingLimit,
  validate({ headers: idempotencyHeader, body: createBookingSchema }),
  bookingController.create
);
router.post(
  '/:id/pay',
  validate({ headers: idempotencyHeader, params: idParams }),
  bookingController.pay
);
router.post('/:id/cancel', validate({ params: idParams }), bookingController.cancel);

module.exports = router;
