const pool = require('../db/pool');

const COLUMNS = `
  p.id, p.booking_id AS bookingId, p.razorpay_order_id AS orderId,
  p.razorpay_payment_id AS paymentId, p.amount_paise AS amountPaise, p.status`;

// Returns false if the booking already has a payment (a parallel request was faster)
async function create(db, { bookingId, orderId, amountPaise }) {
  try {
    await db.query(
      'INSERT INTO payments (booking_id, razorpay_order_id, amount_paise) VALUES (?, ?, ?)',
      [bookingId, orderId, amountPaise]
    );
    return true;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return false;
    throw err;
  }
}

async function findByBookingId(db, bookingId) {
  const [rows] = await db.query(`SELECT ${COLUMNS} FROM payments p WHERE p.booking_id = ?`, [
    bookingId,
  ]);
  return rows[0];
}

async function findByOrderId(db, orderId) {
  const [rows] = await db.query(
    `SELECT ${COLUMNS}, b.user_id AS userId
     FROM payments p
     JOIN bookings b ON b.id = p.booking_id
     WHERE p.razorpay_order_id = ?`,
    [orderId]
  );
  return rows[0];
}

// The customer has paid: status is PAID, or REFUND_PENDING if the seats are gone
async function saveResult(db, id, { status, paymentId }) {
  await db.query('UPDATE payments SET status = ?, razorpay_payment_id = ? WHERE id = ?', [
    status,
    paymentId,
    id,
  ]);
}

async function markRefunded(id, refundId) {
  await pool.query(
    "UPDATE payments SET status = 'REFUNDED', razorpay_refund_id = ? WHERE id = ?",
    [refundId, id]
  );
}

// Moves a failed refund to the back of the line
async function postponeRefund(id) {
  await pool.query('UPDATE payments SET updated_at = NOW() WHERE id = ?', [id]);
}

// One minute old: younger ones are being refunded right now, or have just failed
async function findRefundsToRetry(limit) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS}
     FROM payments p
     WHERE p.status = 'REFUND_PENDING' AND p.updated_at <= NOW() - INTERVAL 1 MINUTE
     ORDER BY p.updated_at
     LIMIT ?`,
    [limit]
  );
  return rows;
}

module.exports = {
  create, findByBookingId, findByOrderId, saveResult, markRefunded, postponeRefund,
  findRefundsToRetry,
};
