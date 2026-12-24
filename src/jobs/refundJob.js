const env = require('../config/env');
const paymentService = require('../services/paymentService');

const EVERY_MS = 60_000;

// Tries failed refunds again, for example when Razorpay was down or the app stopped halfway.
// Several servers may do this at once: the refund's idempotency key prevents a double refund.
function startRefundJob() {
  if (env.paymentProvider !== 'razorpay') return () => {};
  const timer = setInterval(() => {
    paymentService.retryRefunds().catch((err) => console.error('Refund job failed:', err.message));
  }, EVERY_MS);
  return () => clearInterval(timer);
}

module.exports = startRefundJob;
