const authService = require('../services/authService');

async function signup(req, res) {
  res.status(201).json(await authService.signup(req.valid.body));
}

async function login(req, res) {
  res.json(await authService.login(req.valid.body));
}

async function me(req, res) {
  res.json({ user: await authService.getUser(req.user.id) });
}

module.exports = { signup, login, me };
