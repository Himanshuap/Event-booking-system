const crypto = require('crypto');
const env = require('../../config/env');
const httpError = require('../../utils/httpError');

const API_URL = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 10_000;

async function send(method, path, { body, headers } = {}) {
  const login = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Basic ${login}`, 'Content-Type': 'application/json', ...headers },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw httpError(`Razorpay ${method} ${path}: ${res.status} ${data.error?.description}`, 502);
  }
  return data;
}

// Returns the order id
async function createOrder({ bookingId, amountPaise }) {
  const order = await send('POST', '/orders', {
    body: {
      amount: amountPaise,
      currency: 'INR',
      notes: { booking_id: String(bookingId) },
      // Take the money as soon as the bank approves it. If the bank approves it more than
      // 12 minutes (the minimum) later, Razorpay gives it back by itself.
      payment: {
        capture: 'automatic',
        capture_options: {
          automatic_expiry_period: 12,
          manual_expiry_period: 12,
          refund_speed: 'normal',
        },
      },
    },
  });
  return order.id;
}

// Full refund. Returns the refund id, or null if the money was already given back another way.
async function refund({ paymentId, amountPaise }) {
  try {
    const result = await send('POST', `/payments/${paymentId}/refund`, {
      body: { amount: amountPaise, speed: 'normal' },
      // Same key = same refund, so trying again can never refund twice
      headers: { 'X-Refund-Idempotency': `refund_${paymentId}` },
    });
    return result.id;
  } catch (err) {
    // For example someone refunded it in the Razorpay dashboard
    const payment = await send('GET', `/payments/${paymentId}`);
    if (payment.status === 'refunded') return null;
    throw err;
  }
}

// HMAC-SHA256: only someone who knows the secret can make a valid signature for this text
function isSigned(text, signature, secret) {
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(text).digest('hex'));
  const received = Buffer.from(String(signature));
  // timingSafeEqual always takes equally long, so the time does not reveal how many characters
  // were right. It throws for different lengths.
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

const isPaymentSigned = ({ orderId, paymentId, signature }) =>
  isSigned(`${orderId}|${paymentId}`, signature, env.razorpayKeySecret);

const isWebhookSigned = (rawBody, signature) =>
  isSigned(rawBody, signature, env.razorpayWebhookSecret);

module.exports = { createOrder, refund, isPaymentSigned, isWebhookSigned };
