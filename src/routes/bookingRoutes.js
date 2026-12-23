const express = require('express');
const bookingController = require('../controllers/bookingController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { createBookingSchema } = require('../validation/bookingSchemas');

const router = express.Router();

router.use(requireAuth);
router.post('/', validate({ body: createBookingSchema }), bookingController.create);

module.exports = router;
