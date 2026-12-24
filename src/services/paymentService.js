const env = require('../config/env');
const pool = require('../db/pool');
const withTransaction = require('../db/transaction');
const bookingRepository = require('../repositories/bookingRepository');
const eventSeatRepository = require('../repositories/eventSeatRepository');
const paymentRepository = require('../repositories/paymentRepository');
const webhookEventRepository = require('../repositories/webhookEventRepository');
const bookingService = require('./bookingService');
const seatMapCache = require('./seatMapCache');
const mock = require('./payments/mock');
const razorpay = require('./payments/razorpay');
const razorpayClient = require('./payments/razorpayClient');
const httpError = require('../utils/httpError');

const PAID_EVENTS = ['payment.captured', 'order.paid'];
const REFUND_BATCH_SIZE = 20;

// Strategy pattern: both have the same pay() function, PAYMENT_PROVIDER picks one.
// mock returns { booking }, razorpay returns { checkout } for the payment popup.
const strategies = { mock, razorpay };

const pay = (request) => strategies[env.paymentProvider].pay(request);

function requireRazorpay() {
  if (env.paymentProvider !== 'razorpay') throw httpError('Route not found', 404);
}

// The one place where a successful payment is handled, for both /verify and the webhook.
// Whoever locks the booking first does the work; the other one then sees it is done.
async function recordPayment(connection, { orderId, paymentId }) {
  const found = await paymentRepository.findByOrderId(connection, orderId);
  if (!found) return null; // not one of our orders
  const booking = await bookingRepository.lockById(connection, found.bookingId);
  // Read again: it may have changed while we waited for the lock
  const payment = await paymentRepository.findByOrderId(connection, orderId);
  if (payment.status !== 'CREATED') return { payment, isNew: false };

  const canConfirm =
    booking.status === 'HELD' && !(await eventSeatRepository.hasExpiredHold(connection, booking.id));
  if (canConfirm) await bookingService.confirmLockedBooking(connection, booking.id);

  // Too late: only mark it here. The refund itself is an API call, so it happens after the commit.
  const status = canConfirm ? 'PAID' : 'REFUND_PENDING';
  await paymentRepository.saveResult(connection, payment.id, { status, paymentId });
  return { payment: { ...payment, status, paymentId }, eventId: booking.eventId, isNew: true };
}

// Call this after the commit
async function finishPayment(result) {
  if (!result?.isNew) return;
  if (result.payment.status === 'PAID') await seatMapCache.invalidate(result.eventId);
  // No await: Razorpay wants a fast answer. If this fails, the refund job tries again.
  else refund(result.payment);
}

// Never throws
async function refund(payment) {
  try {
    const refundId = await razorpayClient.refund(payment);
    await paymentRepository.markRefunded(payment.id, refundId);
  } catch (err) {
    console.error(`Refund of payment ${payment.id} failed, will try again:`, err.message);
    await paymentRepository.postponeRefund(payment.id).catch(() => {});
  }
}

// The browser calls this after the popup reports success
async function verifyPayment({ userId, orderId, paymentId, signature }) {
  requireRazorpay();
  const payment = await paymentRepository.findByOrderId(pool, orderId);
  if (!payment || payment.userId !== userId) throw httpError('Payment not found', 404);
  if (!razorpayClient.isPaymentSigned({ orderId, paymentId, signature })) {
    throw httpError('Invalid payment signature', 400);
  }

  const result = await withTransaction((connection) =>
    recordPayment(connection, { orderId, paymentId })
  );
  await finishPayment(result);
  if (result.payment.status !== 'PAID') {
    throw httpError('Your payment arrived after the hold ended. You will get a full refund', 409);
  }
  return bookingRepository.findDetails(pool, payment.bookingId);
}

// Razorpay's server calls this, also when the customer closed the browser after paying
async function handleWebhook({ rawBody, signature, eventId }) {
  requireRazorpay();
  // rawBody is the exact bytes Razorpay signed. Parsed and stringified JSON could differ.
  if (!Buffer.isBuffer(rawBody) || !razorpayClient.isWebhookSigned(rawBody, signature)) {
    throw httpError('Invalid webhook signature', 400);
  }
  if (!eventId) throw httpError('X-Razorpay-Event-Id is required', 400);

  const { event, payload } = JSON.parse(rawBody.toString());
  if (!PAID_EVENTS.includes(event)) return;
  const { id: paymentId, order_id: orderId } = payload.payment.entity;

  // The event id and the work are in ONE transaction: if the work fails, the id is rolled back
  // too, we answer 500, and Razorpay sends the event again
  const result = await withTransaction(async (connection) => {
    const isNew = await webhookEventRepository.claim(connection, { eventId, eventType: event });
    return isNew ? recordPayment(connection, { orderId, paymentId }) : null;
  });
  await finishPayment(result);
}

// Called by the refund job
async function retryRefunds() {
  const payments = await paymentRepository.findRefundsToRetry(REFUND_BATCH_SIZE);
  for (const payment of payments) await refund(payment);
}

module.exports = { pay, verifyPayment, handleWebhook, retryRefunds };
