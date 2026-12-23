const eventService = require('../services/eventService');

async function create(req, res) {
  res.status(201).json({ event: await eventService.createEvent(req.valid.body) });
}

async function list(req, res) {
  res.json(await eventService.listEvents(req.valid.query));
}

async function get(req, res) {
  res.json({ event: await eventService.getEvent(req.valid.params.id) });
}

async function seatMap(req, res) {
  res.type('json').send(await eventService.getSeatMapJson(req.valid.params.id));
}

module.exports = { create, list, get, seatMap };
