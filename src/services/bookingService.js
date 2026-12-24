const env = require('../config/env');
const withTransaction = require('../db/transaction');
const bookingRepository = require('../repositories/bookingRepository');
const eventSeatRepository = require('../repositories/eventSeatRepository');
const eventService = require('./eventService');
const idempotencyService = require('./idempotencyService');
const seatMapCache = require('./seatMapCache');
const { assertCanMove } = require('./bookingStates');
const pessimistic = require('./locking/pessimistic');
const optimistic = require('./locking/optimistic');
const httpError = require('../utils/httpError');

const MY_BOOKINGS_LIMIT = 50;
const EXPIRE_BATCH_SIZE = 100;

// Strategy pattern: both have the same hold() function, LOCK_STRATEGY picks one
const strategies = { pessimistic, optimistic };

async function holdSeats({ userId, eventId, seatIds, idempotencyKey }) {
  // Always lock in the same order. Otherwise A locks 1 then wants 2, while B locks 2
  // then wants 1, and both wait forever (deadlock).
  const sortedIds = [...seatIds].sort((a, b) => a - b);

  const booking = await idempotencyService.runOnce(
    { userId, key: idempotencyKey, request: { action: 'hold', eventId, seatIds: sortedIds } },
    async (connection) => {
      const event = await eventService.getEvent(eventId, connection);
      if (event.startsAt <= new Date()) throw httpError('This event has already started', 409);

      const bookingId = await strategies[env.lockStrategy].hold(connection, {
        userId, eventId, seatIds: sortedIds, holdMinutes: env.holdMinutes,
      });
      return bookingRepository.findDetails(connection, bookingId);
    }
  );
  await seatMapCache.invalidate(eventId);
  return booking;
}

// Someone else's booking gives 404, not 403, so nobody can find out which ids exist
async function lockOwnBooking(connection, { userId, bookingId }) {
  const booking = await bookingRepository.lockById(connection, bookingId);
  if (!booking || booking.userId !== userId) throw httpError('Booking not found', 404);
  return booking;
}

// Locks the booking and checks that it can still be paid
async function lockPayableBooking(connection, { userId, bookingId }) {
  const booking = await lockOwnBooking(connection, { userId, bookingId });
  assertCanMove(booking.status, 'CONFIRMED');
  // Check the time here too: the background job may not have run yet
  if (await eventSeatRepository.hasExpiredHold(connection, bookingId)) {
    throw httpError('This hold has expired, please select your seats again', 409);
  }
}

// Only call this after locking the booking and checking its status and time
async function confirmLockedBooking(connection, bookingId) {
  await bookingRepository.updateStatus(connection, bookingId, 'CONFIRMED');
  await eventSeatRepository.markBooked(connection, bookingId);
}

// Mock payment: always succeeds, so paying and confirming are one step
async function payBooking({ userId, bookingId, idempotencyKey }) {
  const paid = await idempotencyService.runOnce(
    { userId, key: idempotencyKey, request: { action: 'pay', bookingId } },
    async (connection) => {
      await lockPayableBooking(connection, { userId, bookingId });
      await confirmLockedBooking(connection, bookingId);
      return bookingRepository.findDetails(connection, bookingId);
    }
  );
  await seatMapCache.invalidate(paid.eventId);
  return paid;
}

async function cancelBooking({ userId, bookingId }) {
  const cancelled = await withTransaction(async (connection) => {
    const booking = await lockOwnBooking(connection, { userId, bookingId });
    assertCanMove(booking.status, 'CANCELLED');
    const { startsAt } = await eventService.getEvent(booking.eventId, connection);
    if (startsAt <= new Date()) throw httpError('This event has already started', 409);

    await bookingRepository.updateStatus(connection, bookingId, 'CANCELLED');
    await eventSeatRepository.release(connection, bookingId);
    return bookingRepository.findDetails(connection, bookingId);
  });
  await seatMapCache.invalidate(cancelled.eventId);
  return cancelled;
}

const hasExpiredHolds = async () => (await eventSeatRepository.findExpiredBookingIds(1)).length > 0;

// Called by the background job. Returns how many bookings expired.
async function releaseExpiredHolds() {
  const bookingIds = await eventSeatRepository.findExpiredBookingIds(EXPIRE_BATCH_SIZE);
  let released = 0;
  for (const bookingId of bookingIds) {
    // One small transaction per booking, so locks are held only briefly
    const expiredEventId = await withTransaction(async (connection) => {
      const booking = await bookingRepository.lockById(connection, bookingId);
      // It may have been paid or cancelled between the search and the lock
      if (booking.status !== 'HELD') return null;
      await bookingRepository.updateStatus(connection, bookingId, 'EXPIRED');
      await eventSeatRepository.release(connection, bookingId);
      return booking.eventId;
    });
    if (expiredEventId) {
      await seatMapCache.invalidate(expiredEventId);
      released++;
    }
  }
  return released;
}

const listBookings = (userId) => bookingRepository.findByUser(userId, MY_BOOKINGS_LIMIT);

module.exports = {
  holdSeats, lockPayableBooking, confirmLockedBooking, payBooking, cancelBooking,
  hasExpiredHolds, releaseExpiredHolds, listBookings,
};
