const express = require('express');
const paymentController = require('../controllers/paymentController');

const router = express.Router();

// No login: the signature proves that it is Razorpay. express.raw keeps the body as bytes.
router.post(
  '/razorpay',
  express.raw({ type: 'application/json', limit: '1mb' }),
  paymentController.webhook
);

module.exports = router;
