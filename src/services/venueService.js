const withTransaction = require('../db/transaction');
const venueRepository = require('../repositories/venueRepository');
const httpError = require('../utils/httpError');

// [{ category, pricePaise, rows: ['A', 'B'], seatsPerRow: 10 }] -> one object per seat
function buildSeats(sections) {
  const seats = [];
  for (const { category, pricePaise, rows, seatsPerRow } of sections) {
    for (const row of rows) {
      for (let number = 1; number <= seatsPerRow; number++) {
        seats.push({ row, number, category, pricePaise });
      }
    }
  }
  return seats;
}

async function createVenue({ name, city, sections }) {
  const seats = buildSeats(sections);
  try {
    const id = await withTransaction(async (connection) => {
      const venueId = await venueRepository.create(connection, { name, city });
      await venueRepository.createSeats(connection, venueId, seats);
      return venueId;
    });
    return { id, name, city, seatCount: seats.length };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw httpError('This venue already exists in this city', 409);
    throw err;
  }
}

module.exports = { buildSeats, createVenue, listVenues: venueRepository.findAll };
