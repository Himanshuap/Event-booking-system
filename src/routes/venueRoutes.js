const express = require('express');
const venueController = require('../controllers/venueController');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createVenueSchema } = require('../validation/catalogSchemas');

const router = express.Router();

router.use(requireAuth, requireAdmin);
router.get('/', venueController.list);
router.post('/', validate({ body: createVenueSchema }), venueController.create);

module.exports = router;
