const express = require('express');
const paymentController = require('../controllers/paymentController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { verifyPaymentSchema } = require('../validation/paymentSchemas');

const router = express.Router();

router.post('/verify', requireAuth, validate({ body: verifyPaymentSchema }), paymentController.verify);

module.exports = router;
