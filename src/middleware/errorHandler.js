const { sendError } = require('../utils/response');
const { logErrorToFile } = require('../utils/logger');

function notFoundHandler(req, res) {
  return sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`);
}

function errorHandler(err, req, res, next) {
  // Handle malformed JSON bodies cleanly
  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'Invalid JSON payload.');
  }

  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error.';
  let errors = err.errors || null;

  // Map common SQLite constraint errors to clean HTTP codes
  if (err.code === 'SQLITE_CONSTRAINT') {
    if (message.includes('UNIQUE')) {
      statusCode = 409;
      message = 'A record with this unique value already exists.';
    } else if (message.includes('FOREIGN KEY')) {
      statusCode = 409;
      message = 'Operation violates a related record constraint.';
    } else {
      statusCode = 400;
      message = 'Database constraint validation failed.';
    }
  }

  // Log server errors (and unexpected errors) asynchronously to file
  if (statusCode >= 500 || !err.isOperational) {
    logErrorToFile(err, req);
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err.message);
  }

  if (statusCode === 500 && !err.isOperational) {
    message = 'Internal server error.';
    errors = null;
  }

  return sendError(res, statusCode, message, errors);
}

module.exports = { notFoundHandler, errorHandler };
