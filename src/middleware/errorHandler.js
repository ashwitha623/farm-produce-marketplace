const { sendError } = require('../utils/response');
const { logErrorToFile } = require('../utils/logger');

function notFoundHandler(req, res) {
  return sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`);
}

function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'Invalid JSON payload.');
  }

  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error.';
  let errors = err.errors || null;

  // Mongoose invalid ObjectId cast error
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}.`;
    errors = null;
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed.';
    errors = Object.values(err.errors).map((e) => e.message);
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || {}).join(', ');
    message = fields
      ? `A record with this ${fields} already exists.`
      : 'A record with this unique value already exists.';
    errors = null;
  }

  if (statusCode >= 500 && !err.isOperational) {
    logErrorToFile(err, req);
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err.message);
    message = 'Internal server error.';
    errors = null;
  }

  return sendError(res, statusCode, message, errors);
}

module.exports = { notFoundHandler, errorHandler };
