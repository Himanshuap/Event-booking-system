const venueService = require('../services/venueService');

async function create(req, res) {
  res.status(201).json({ venue: await venueService.createVenue(req.valid.body) });
}

async function list(req, res) {
  res.json({ venues: await venueService.listVenues() });
}

module.exports = { create, list };
