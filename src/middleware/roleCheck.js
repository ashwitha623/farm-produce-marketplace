const AppError = require('../utils/AppError');

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required before role check.', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Allowed role(s): ${allowedRoles.join(', ')}.`,
          403
        )
      );
    }

    next();
  };
}

module.exports = authorize;
