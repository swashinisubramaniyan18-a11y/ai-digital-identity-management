const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function signToken(payload, secret, expiresIn) {
  return jwt.sign(payload, secret, { expiresIn });
}

function verifyToken(token, secret) {
  try {
    return jwt.verify(token, secret);
  } catch (err) {
    throw new AppError('Invalid or expired token', 401, 'TOKEN_INVALID');
  }
}

function signAccessToken(user) {
  return signToken(
    { sub: user.id, email: user.email, role: user.role, isOwner: user.is_owner },
    env.jwt.accessSecret,
    env.jwt.accessExpires
  );
}

function signRefreshToken(user) {
  return signToken(
    { sub: user.id, type: 'refresh' },
    env.jwt.refreshSecret,
    env.jwt.refreshExpires
  );
}

function signChallengeToken(user, loginHistoryId, riskLevel) {
  return signToken(
    { sub: user.id, loginHistoryId, riskLevel, type: 'challenge' },
    env.jwt.challengeSecret,
    env.jwt.challengeExpires
  );
}

function verifyAccessToken(token) {
  return verifyToken(token, env.jwt.accessSecret);
}

function verifyRefreshToken(token) {
  const payload = verifyToken(token, env.jwt.refreshSecret);
  if (payload.type !== 'refresh') {
    throw new AppError('Invalid refresh token', 401, 'TOKEN_INVALID');
  }
  return payload;
}

function verifyChallengeToken(token) {
  const payload = verifyToken(token, env.jwt.challengeSecret);
  if (payload.type !== 'challenge') {
    throw new AppError('Invalid challenge token', 401, 'TOKEN_INVALID');
  }
  return payload;
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  signChallengeToken,
  verifyAccessToken,
  verifyRefreshToken,
  verifyChallengeToken,
};
