const httpError = require('../utils/httpError');

// The only valid moves. EXPIRED and CANCELLED are final.
const NEXT_STATES = {
  HELD: ['CONFIRMED', 'EXPIRED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED'],
  EXPIRED: [],
  CANCELLED: [],
};

function assertCanMove(from, to) {
  if (!NEXT_STATES[from].includes(to)) {
    throw httpError(`A booking that is ${from} cannot become ${to}`, 409);
  }
}

module.exports = { assertCanMove };
