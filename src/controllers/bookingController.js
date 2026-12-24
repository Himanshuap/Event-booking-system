const bookingService = require('../services/bookingService');
const paymentService = require('../services/paymentService');

async function create(req, res) {
  const booking = await bookingService.holdSeats({
    ...req.valid.body,
    userId: req.user.id,
    idempotencyKey: req.valid.headers['idempotency-key'],
  });
  res.status(201).json({ booking });
}

async function pay(req, res) {
  const result = await paymentService.pay({
    userId: req.user.id,
    bookingId: req.valid.params.id,
    idempotencyKey: req.valid.headers['idempotency-key'],
  });
  res.json(result); // { booking } from the mock, { checkout } from Razorpay
}

async function cancel(req, res) {
  const booking = await bookingService.cancelBooking({
    userId: req.user.id,
    bookingId: req.valid.params.id,
  });
  res.json({ booking });
}

async function list(req, res) {
  res.json({ bookings: await bookingService.listBookings(req.user.id) });
}

module.exports = { create, pay, cancel, list };
