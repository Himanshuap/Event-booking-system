const env = require('../../config/env');
const pool = require('../../db/pool');
const withTransaction = require('../../db/transaction');
const bookingRepository = require('../../repositories/bookingRepository');
const paymentRepository = require('../../repositories/paymentRepository');
const bookingService = require('../bookingService');
const razorpayClient = require('./razorpayClient');
const httpError = require('../../utils/httpError');

const MIN_AMOUNT_PAISE = 100; // Razorpay's minimum

// Creates the Razorpay order, or reuses it. The booking is confirmed later, by paymentService.
// No idempotency key needed here: UNIQUE (booking_id) already allows only one order per booking.
async function pay({ userId, bookingId }) {
  const { amountPaise, existing } = await withTransaction(async (connection) => {
    await bookingService.lockPayableBooking(connection, { userId, bookingId });
    const { totalPaise } = await bookingRepository.findDetails(connection, bookingId);
    return {
      amountPaise: totalPaise,
      existing: await paymentRepository.findByBookingId(connection, bookingId),
    };
  });
  if (amountPaise < MIN_AMOUNT_PAISE) throw httpError('Bookings below ₹1 cannot be paid online', 409);

  // Outside the transaction: a slow Razorpay must not keep rows locked
  const payment = existing || (await createPayment({ bookingId, amountPaise }));
  return {
    checkout: {
      keyId: env.razorpayKeyId, // public, unlike the key secret
      orderId: payment.orderId,
      amountPaise: payment.amountPaise,
      currency: 'INR',
    },
  };
}

async function createPayment({ bookingId, amountPaise }) {
  let orderId;
  try {
    orderId = await razorpayClient.createOrder({ bookingId, amountPaise });
  } catch (err) {
    // Bad keys, timeout or no network. The error handler logs the real reason.
    err.status = 502;
    err.publicMessage = 'Payment is not available right now, please try again';
    throw err;
  }
  // If a parallel request saved its order first, use that one. Ours is never shown to anyone.
  await paymentRepository.create(pool, { bookingId, orderId, amountPaise });
  return paymentRepository.findByBookingId(pool, bookingId);
}

module.exports = { pay };
