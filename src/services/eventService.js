const withTransaction = require('../db/transaction');
const eventRepository = require('../repositories/eventRepository');
const eventSeatRepository = require('../repositories/eventSeatRepository');
const seatMapCache = require('./seatMapCache');
const httpError = require('../utils/httpError');

async function createEvent({ venueId, name, category = 'other', startsAt }) {
  if (startsAt <= new Date()) throw httpError('startsAt must be in the future', 400);
  try {
    // One transaction: an event without its seats must never exist
    return await withTransaction(async (connection) => {
      const id = await eventRepository.create(connection, { venueId, name, category, startsAt });
      const seatCount = await eventSeatRepository.createForEvent(connection, id, venueId);
      return { id, venueId, name, category, startsAt, seatCount };
    });
  } catch (err) {
    // The foreign key tells us the venue does not exist
    if (err.code === 'ER_NO_REFERENCED_ROW_2') throw httpError('Venue not found', 404);
    throw err;
  }
}

async function listEvents({ city, category, from, to, cursor, limit }) {
  // Ask for one extra row to know whether there is a next page
  const rows = await eventRepository.findPage({
    city, category, to, cursor, from: from || new Date(), limit: limit + 1,
  });
  const events = rows.slice(0, limit);
  const last = events.at(-1);
  const nextCursor = rows.length > limit ? `${last.startsAt.toISOString()}_${last.id}` : null;
  return { events, nextCursor };
}

async function getEvent(id, db) {
  const event = await eventRepository.findById(id, db);
  if (!event) throw httpError('Event not found', 404);
  return event;
}

// Returns the response body as JSON text.
// Cache-aside: look in Redis, otherwise read MySQL and save the result in Redis
async function getSeatMapJson(eventId) {
  const cached = await seatMapCache.get(eventId);
  if (cached) return cached;

  const seats = await eventSeatRepository.findSeatMap(eventId);
  // Every event has at least one seat, so no rows means no event
  if (seats.length === 0) throw httpError('Event not found', 404);
  const json = JSON.stringify({ seats });
  await seatMapCache.set(eventId, json);
  return json;
}

module.exports = { createEvent, listEvents, getEvent, getSeatMapJson };
