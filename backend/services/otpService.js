const crypto = require('crypto');
const otpModel = require('../models/otpModel');
const AppError = require('../utils/AppError');

function generateOtp(length = 6) {
  return crypto.randomInt(0, 10 ** length).toString().padStart(length, '0');
}

async function issueOtp(userId, purpose, channel = 'email') {
  const otpCode = generateOtp();
  await otpModel.create({ userId, otpCode, purpose, channel });
  return otpCode;
}

async function verifyOtp(userId, otpCode, purpose) {
  if (!otpCode || !/^\d{6}$/.test(otpCode)) {
    throw new AppError('OTP must be a 6-digit code', 400, 'OTP_INVALID_FORMAT');
  }
  const record = await otpModel.verify(userId, otpCode, purpose);
  if (!record) {
    throw new AppError('Invalid or expired OTP', 401, 'OTP_INVALID');
  }
  return record;
}

module.exports = { generateOtp, issueOtp, verifyOtp };
