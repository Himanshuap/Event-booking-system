const bookingService = require('../bookingService');

// Always succeeds, so paying and confirming are one step
async function pay(request) {
  return { booking: await bookingService.payBooking(request) };
}

module.exports = { pay };
