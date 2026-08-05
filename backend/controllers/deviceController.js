const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const trustedDeviceModel = require('../models/trustedDeviceModel');
const loginHistoryModel = require('../models/loginHistoryModel');
const { normalizeDeviceToken, rememberTrustedDevice } = require('../services/deviceService');
const { collectContext } = require('../services/contextService');
const { getLocation } = require('../services/locationService');
const auditService = require('../services/auditService');

const listDevices = asyncHandler(async (req, res, next) => {
  const devices = await trustedDeviceModel.findByUser(req.user.id);
  return success(res, devices);
});

const trustCurrentDevice = asyncHandler(async (req, res, next) => {
  const context = collectContext(req, req.body);
  const location = getLocation(context.ipAddress);
  Object.assign(context, {
    locationCity: location.city,
    locationCountry: location.country,
    locationLat: location.lat,
    locationLng: location.lng,
  });
  const history = await loginHistoryModel.recentSuccessful(req.user.id, 10);
  const result = await rememberTrustedDevice(req.user.id, context, history);

  await auditService.log(req, {
    userId: req.user.id,
    action: result.created ? 'DEVICE_TRUSTED' : 'DEVICE_REFRESHED',
    entity: 'trusted_devices',
    entityId: result.record ? result.record.id : null,
    details: { deviceName: context.deviceName, deviceType: context.deviceType },
  });

  return success(res, result.record, result.created ? 'Device added to trusted list.' : 'Device already trusted.');
});

const revokeDevice = asyncHandler(async (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  const removed = await trustedDeviceModel.remove(id, req.user.id);
  if (!removed) return next(new AppError('Trusted device not found', 404, 'NOT_FOUND'));

  await auditService.log(req, {
    userId: req.user.id,
    action: 'DEVICE_REVOKED',
    entity: 'trusted_devices',
    entityId: id,
  });
  return success(res, null, 'Device revoked.');
});

const enrollBiometric = asyncHandler(async (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  const device = await trustedDeviceModel.findByUser(req.user.id);
  const target = device.find((d) => d.id === id);
  if (!target) return next(new AppError('Trusted device not found', 404, 'NOT_FOUND'));

  const updated = await trustedDeviceModel.updateBiometric(id, req.user.id, true);
  await auditService.log(req, {
    userId: req.user.id,
    action: 'BIOMETRIC_ENROLLED',
    entity: 'trusted_devices',
    entityId: id,
  });
  return success(res, updated, 'Biometric enrolled for this device.');
});

const validateDeviceToken = asyncHandler(async (req, res, next) => {
  const token = normalizeDeviceToken(req.query.token || req.body.deviceToken);
  const device = token ? await trustedDeviceModel.findByToken(req.user.id, token) : null;
  return success(res, { trusted: !!device, device });
});

module.exports = { listDevices, trustCurrentDevice, revokeDevice, enrollBiometric, validateDeviceToken };
