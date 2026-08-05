const AppError = require('../utils/AppError');

function requireOwner(req, res, next) {
  if (!req.user || (!req.user.is_owner && req.user.role !== 'owner')) {
    return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));
  }
  next();
}

module.exports = requireOwner;
