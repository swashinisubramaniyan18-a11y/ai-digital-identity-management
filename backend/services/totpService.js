const crypto = require('crypto');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const userModel = require('../models/userModel');
const AppError = require('../utils/AppError');

function generateSecret() {
  return authenticator.generateSecret();
}

function otpauthUrl(secret, email) {
  return authenticator.keyuri(email, 'AI Digital Identity', secret);
}

async function generateQrDataUrl(secret, email) {
  return QRCode.toDataURL(otpauthUrl(secret, email));
}

function verifyCode(secret, token) {
  if (!token || !/^\d{6}$/.test(token)) {
    throw new AppError('TOTP must be a 6-digit code', 400, 'TOTP_INVALID_FORMAT');
  }
  try {
    return authenticator.verify({ token, secret });
  } catch (err) {
    return false;
  }
}

async function setupTotp(user) {
  const secret = generateSecret();
  const qr = await generateQrDataUrl(secret, user.email);
  await userModel.update(user.id, { totp_secret: secret, totp_enabled: false });
  return { secret, qr, otpauth: otpauthUrl(secret, user.email) };
}

async function confirmTotp(user, token) {
  const ok = verifyCode(user.totp_secret, token);
  if (!ok) {
    throw new AppError('Invalid authenticator code', 401, 'TOTP_INVALID');
  }
  await userModel.update(user.id, { totp_enabled: true });
  return { enabled: true };
}

module.exports = { setupTotp, confirmTotp, verifyCode, generateSecret };
