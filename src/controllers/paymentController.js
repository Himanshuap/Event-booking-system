const paymentService = require('../services/paymentService');

async function verify(req, res) {
  const { body } = req.valid;
  const booking = await paymentService.verifyPayment({
    userId: req.user.id,
    orderId: body.razorpay_order_id,
    paymentId: body.razorpay_payment_id,
    signature: body.razorpay_signature,
  });
  res.json({ booking });
}

async function webhook(req, res) {
  await paymentService.handleWebhook({
    rawBody: req.body,
    signature: req.get('X-Razorpay-Signature'),
    eventId: req.get('X-Razorpay-Event-Id'),
  });
  res.sendStatus(200);
}

module.exports = { verify, webhook };
