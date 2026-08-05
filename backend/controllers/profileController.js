const bcrypt = require('bcryptjs');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const userModel = require('../models/userModel');
const { publicUser } = require('./authController');
const totpService = require('../services/totpService');
const auditService = require('../services/auditService');

const getProfile = asyncHandler(async (req, res, next) => {
  const user = await userModel.findById(req.user.id);
  return success(res, publicUser(user));
});

const updateProfile = asyncHandler(async (req, res, next) => {
  const { fullName, phone } = req.body;
  const updates = {};
  if (fullName) updates.full_name = fullName.trim();
  if (phone !== undefined) updates.phone = phone;

  const updated = await userModel.update(req.user.id, updates);
  await auditService.log(req, {
    userId: req.user.id,
    action: 'PROFILE_UPDATED',
    entity: 'user',
    entityId: req.user.id,
  });
  return success(res, publicUser(updated), 'Profile updated.');
});

const changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return next(new AppError('currentPassword and newPassword are required', 400, 'VALIDATION'));
  }
  if (newPassword.length < 8) {
    return next(new AppError('New password must be at least 8 characters', 400, 'VALIDATION'));
  }

  const user = await userModel.findById(req.user.id);
  const ok = await bcrypt.compare(currentPassword, user.password_hash);
  if (!ok) return next(new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS'));

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await userModel.update(req.user.id, { password_hash: passwordHash });

  await auditService.log(req, {
    userId: req.user.id,
    action: 'PASSWORD_CHANGED',
    entity: 'user',
    entityId: req.user.id,
  });
  return success(res, null, 'Password updated.');
});

const setPin = asyncHandler(async (req, res, next) => {
  const { pin } = req.body;
  if (!pin || !/^\d{4,8}$/.test(String(pin))) {
    return next(new AppError('PIN must be 4-8 digits', 400, 'VALIDATION'));
  }
  const securityPinHash = await bcrypt.hash(String(pin), 12);
  await userModel.update(req.user.id, { security_pin_hash: securityPinHash });
  await auditService.log(req, {
    userId: req.user.id,
    action: 'SECURITY_PIN_SET',
    entity: 'user',
    entityId: req.user.id,
  });
  return success(res, null, 'Security PIN configured.');
});

const setupTotp = asyncHandler(async (req, res, next) => {
  const user = await userModel.findById(req.user.id);
  const data = await totpService.setupTotp(user);
  await auditService.log(req, {
    userId: req.user.id,
    action: 'TOTP_SETUP_INITIATED',
    entity: 'user',
    entityId: req.user.id,
  });
  return success(res, data, 'Scan the QR code with your authenticator app, then confirm with a code.');
});

const confirmTotp = asyncHandler(async (req, res, next) => {
  const { code } = req.body;
  const user = await userModel.findById(req.user.id);
  if (!user.totp_secret) return next(new AppError('Start TOTP setup first', 400, 'TOTP_NOT_SETUP'));
  const result = await totpService.confirmTotp(user, code);
  await auditService.log(req, {
    userId: req.user.id,
    action: 'TOTP_ENABLED',
    entity: 'user',
    entityId: req.user.id,
  });
  return success(res, result, 'Two-factor authentication (TOTP) enabled.');
});

const disableTotp = asyncHandler(async (req, res, next) => {
  await userModel.update(req.user.id, { totp_enabled: false, totp_secret: null });
  await auditService.log(req, {
    userId: req.user.id,
    action: 'TOTP_DISABLED',
    entity: 'user',
    entityId: req.user.id,
  });
  return success(res, null, 'TOTP disabled.');
});

const updateNotificationPrefs = asyncHandler(async (req, res, next) => {
  const { email, sms, push } = req.body;
  const user = await userModel.findById(req.user.id);
  const prefs = { ...(user.notification_prefs || {}), email: !!email, sms: !!sms, push: !!push };
  const updated = await userModel.update(req.user.id, { notification_prefs: JSON.stringify(prefs) });
  await auditService.log(req, {
    userId: req.user.id,
    action: 'NOTIFICATION_PREFS_UPDATED',
    entity: 'user',
    entityId: req.user.id,
  });
  return success(res, updated.notification_prefs, 'Notification preferences updated.');
});

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  setPin,
  setupTotp,
  confirmTotp,
  disableTotp,
  updateNotificationPrefs,
};
