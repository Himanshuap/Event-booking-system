const express = require('express');
const authController = require('../controllers/authController');
const validate = require('../middleware/validate');
const rateLimit = require('../middleware/rateLimit');
const env = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const { signupSchema, loginSchema } = require('../validation/authSchemas');

const router = express.Router();

const loginLimit = rateLimit({
  name: 'login', limit: env.loginRateLimit, windowSeconds: 60, keyOf: (req) => req.ip,
});

router.post('/signup', validate({ body: signupSchema }), authController.signup);
router.post('/login', loginLimit, validate({ body: loginSchema }), authController.login);
router.get('/me', requireAuth, authController.me);

module.exports = router;
