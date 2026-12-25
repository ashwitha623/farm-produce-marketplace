const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const { EMAIL_REGEX, isNonEmptyString, throwIfErrors } = require('../middleware/validate');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const PUBLIC_ROLES = ['farmer', 'buyer'];

async function register(req, res, next) {
  try {
    const { name, email, password, role = 'buyer' } = req.body || {};
    const errors = [];

    if (!isNonEmptyString(name, 2)) {
      errors.push('name must be at least 2 characters.');
    }
    if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      errors.push('email must be a valid email address.');
    }
    if (typeof password !== 'string' || password.length < 6) {
      errors.push('password must be at least 6 characters.');
    }
    if (!PUBLIC_ROLES.includes(role)) {
      errors.push(`role must be one of: ${PUBLIC_ROLES.join(', ')}.`);
    }
    throwIfErrors(errors);

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
    });

    return sendSuccess(res, 201, 'User registered successfully.', {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    const errors = [];

    if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      errors.push('email must be a valid email address.');
    }
    if (typeof password !== 'string' || password.length === 0) {
      errors.push('password is required.');
    }
    throwIfErrors(errors);

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user) {
      throw new AppError('Invalid email or password.', 401);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401);
    }

    const token = jwt.sign(
      { sub: user._id.toString(), role: user.role },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    return sendSuccess(res, 200, 'Login successful.', {
      token,
      expiresIn: config.jwtExpiresIn,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await User.findById(req.user.id).select('name email role createdAt');
    return sendSuccess(res, 200, 'Authenticated user fetched.', user);
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, me };
