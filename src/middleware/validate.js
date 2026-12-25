const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\d{10,15}$/;

function isNonEmptyString(value, minLen = 1) {
  return typeof value === 'string' && value.trim().length >= minLen;
}

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isPositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function ensureObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}. Must be a valid MongoDB ObjectId.`, 400);
  }
  return id;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function throwIfErrors(errors) {
  if (errors.length > 0) {
    throw new AppError('Validation failed.', 400, errors);
  }
}

module.exports = {
  DATE_REGEX,
  EMAIL_REGEX,
  PHONE_REGEX,
  isNonEmptyString,
  isValidDate,
  isPositiveNumber,
  ensureObjectId,
  escapeRegex,
  throwIfErrors,
};
