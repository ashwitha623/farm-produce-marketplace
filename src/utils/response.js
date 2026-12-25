function sendSuccess(res, statusCode, message, data = null, meta = null) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== null) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

function sendError(res, statusCode, message, errors = null) {
  const payload = {
    success: false,
    message,
  };

  if (errors && errors.length > 0) {
    payload.errors = errors;
  }

  return res.status(statusCode).json(payload);
}

module.exports = { sendSuccess, sendError };
