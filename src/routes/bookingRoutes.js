const express = require('express');
const bookingController = require('../controllers/bookingController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { idParams } = require('../validation/commonSchemas');
const { createBookingSchema, idempotencyHeader } = require('../validation/bookingSchemas');

const router = express.Router();

router.use(requireAuth);
router.get('/', bookingController.list);
router.post(
  '/',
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
