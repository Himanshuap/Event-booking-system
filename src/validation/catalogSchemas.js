const { z } = require('zod');
const { id } = require('./commonSchemas');

const MAX_SEATS = 5000;
const category = z.enum(['music', 'comedy', 'tech', 'sports', 'theatre', 'other']);

const section = z.object({
  category: z.string().trim().min(1).max(50),
  pricePaise: z.number().int().min(0).max(100_000_000),
  rows: z.array(z.string().trim().toUpperCase().min(1).max(5)).min(1).max(100),
  seatsPerRow: z.number().int().min(1).max(100),
});

const createVenueSchema = z.object({
  name: z.string().trim().min(1).max(150),
  city: z.string().trim().min(1).max(100),
  sections: z
    .array(section)
    .min(1)
    .refine((sections) => {
      const rows = sections.flatMap((s) => s.rows);
      return new Set(rows).size === rows.length;
    }, 'Each row label can be used only once')
    .refine(
      (sections) => sections.reduce((sum, s) => sum + s.rows.length * s.seatsPerRow, 0) <= MAX_SEATS,
      `A venue can have at most ${MAX_SEATS} seats`
    ),
});

const createEventSchema = z.object({
  venueId: z.number().int().positive(),
  name: z.string().trim().min(1).max(200),
  category: category.optional(),
  startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
});

// 2026-01-31 or 2026-01-31T18:00:00Z
const dateFilter = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .transform((value) => new Date(value));

// "<startsAt>_<id>" of the last event on the previous page
const cursor = z.string().transform((value, ctx) => {
  const [startsAt, lastId] = value.split('_');
  const parsed = z.object({ startsAt: z.iso.datetime(), id }).safeParse({ startsAt, id: lastId });
  if (!parsed.success) {
    ctx.addIssue({ code: 'custom', message: 'Invalid cursor' });
    return z.NEVER;
  }
  return { startsAt: new Date(startsAt), id: parsed.data.id };
});

const listEventsSchema = z.object({
  city: z.string().trim().min(1).max(100).optional(),
  category: category.optional(),
  from: dateFilter.optional(),
  to: dateFilter.optional(),
  cursor: cursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

module.exports = { createVenueSchema, createEventSchema, listEventsSchema };
