const { verifyAccessToken } = require('../services/jwtService');
const userModel = require('../models/userModel');
const revokedTokenModel = require('../models/revokedTokenModel');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const authMiddleware = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  const token = header.split(' ')[1];
  const payload = verifyAccessToken(token);

  if (await revokedTokenModel.isRevoked(token)) {
    throw new AppError('Session revoked. Please sign in again.', 401, 'UNAUTHORIZED');
  }

  const user = await userModel.findById(payload.sub);
  if (!user) {
    throw new AppError('Account no longer exists', 401, 'UNAUTHORIZED');
  }
  if (user.account_status === 'blocked') {
    throw new AppError('Account is blocked', 403, 'ACCOUNT_BLOCKED');
  }

  req.user = user;
  req.token = token;
  next();
});

module.exports = authMiddleware;
