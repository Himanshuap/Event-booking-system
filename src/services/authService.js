const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const userRepository = require('../repositories/userRepository');
const httpError = require('../utils/httpError');

const BCRYPT_ROUNDS = 10;

function createToken(user) {
  return jwt.sign({ role: user.role }, env.jwtSecret, {
    subject: String(user.id),
    expiresIn: env.jwtExpiresIn,
  });
}

async function signup({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const id = await userRepository.create({ name, email, passwordHash });
    const user = { id, name, email, role: 'user' };
    return { user, token: createToken(user) };
  } catch (err) {
    // The UNIQUE constraint decides, not a SELECT first: two signups could both pass a SELECT
    if (err.code === 'ER_DUP_ENTRY') throw httpError('Email already registered', 409);
    throw err;
  }
}

async function login({ email, password }) {
  const row = await userRepository.findByEmail(email);
  const ok = row && (await bcrypt.compare(password, row.password_hash));
  // Same message for both cases, so nobody can check which emails exist
  if (!ok) throw httpError('Wrong email or password', 401);

  const user = { id: row.id, name: row.name, email: row.email, role: row.role };
  return { user, token: createToken(user) };
}

async function getUser(id) {
  const user = await userRepository.findById(id);
  if (!user) throw httpError('Invalid or expired token', 401);
  return user;
}

module.exports = { signup, login, getUser, createToken };
