const { z } = require('zod');

const createBookingSchema = z.object({
  eventId: z.number().int().positive(),
  // event_seats ids, as returned by the seat map
  seatIds: z
    .array(z.number().int().positive())
    .min(1)
    .max(10)
    .refine((ids) => new Set(ids).size === ids.length, 'Seats must be unique'),
});

// Any unique string from the client, for example a UUID
const idempotencyHeader = z.object({
  'idempotency-key': z.string('is required').trim().min(1).max(100),
});

module.exports = { createBookingSchema, idempotencyHeader };
