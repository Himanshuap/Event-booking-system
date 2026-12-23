const bookingService = require('../services/bookingService');

async function create(req, res) {
  const booking = await bookingService.holdSeats({ userId: req.user.id, ...req.valid.body });
  res.status(201).json({ booking });
}

module.exports = { create };
