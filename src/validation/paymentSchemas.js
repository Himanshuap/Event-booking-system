const { z } = require('zod');

const text = z.string().min(1).max(200);

// The names are the ones Razorpay Checkout gives to the browser
const verifyPaymentSchema = z.object({
  razorpay_order_id: text,
  razorpay_payment_id: text,
  razorpay_signature: text,
});

module.exports = { verifyPaymentSchema };
