const crypto = require('crypto');
const env = require('../config/env');
const trustedDeviceModel = require('../models/trustedDeviceModel');
const notificationModel = require('../models/notificationModel');

function generateDeviceToken() {
  return crypto.randomBytes(32).toString('hex');
}

function normalizeDeviceToken(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (cleaned.length < 16 || cleaned.length > 255) return null;
  return cleaned;
}

function isNewDevice(rawToken) {
  return !normalizeDeviceToken(rawToken);
}

function computeTrustScore(device) {
  if (!device) return 0;
  const loginCount = device.login_count || 1;
  const recencyBonus = new Date(device.last_used) > new Date(Date.now() - 7 * 24 * 3600 * 1000) ? 15 : 0;
  const biometricBonus = device.biometric_enrolled ? 15 : 0;
  const usageBonus = Math.min(25, loginCount * 5);
  return Math.max(0, Math.min(100, 45 + usageBonus + biometricBonus + recencyBonus));
}

async function loadTrustState(userId, context, history) {
  const token = normalizeDeviceToken(context.deviceToken);
  const device = token ? await trustedDeviceModel.findByToken(userId, token) : null;
  const browserOs = device
    ? device
    : await trustedDeviceModel.findByBrowserOs(userId, context.browser, context.os);

  const trustedLocation = (history || []).some(
    (h) =>
      h.location_city &&
      h.location_city.toLowerCase() === (context.locationCity || '').toLowerCase() &&
      h.location_country &&
      h.location_country.toLowerCase() === (context.locationCountry || '').toLowerCase()
  );

  return {
    device,
    browserOs,
    isTrustedDevice: !!device,
    trustedLocation,
    trustScore: computeTrustScore(device),
  };
}

async function rememberTrustedDevice(userId, context, history) {
  const token = normalizeDeviceToken(context.deviceToken);
  if (!token) {
    return {
      created: false,
      reason: 'No device token provided; client must persist one',
    };
  }
  const existing = await trustedDeviceModel.findByToken(userId, token);
  const isKnownLocation = (history || []).some(
    (h) =>
      h.location_city &&
      h.location_city.toLowerCase() === (context.locationCity || '').toLowerCase()
  );

  const record = await trustedDeviceModel.upsert({
    userId,
    deviceToken: token,
    deviceName: context.deviceName,
    deviceType: context.deviceType,
    browser: context.browser,
    os: context.os,
    locationCity: context.locationCity,
    locationCountry: context.locationCountry,
    biometricEnrolled: existing ? existing.biometric_enrolled : false,
  });

  if (record) {
    const refreshed = await trustedDeviceModel.updateTrustScore(record.id, userId, computeTrustScore(record));
    return { created: !existing, record: refreshed || record, isKnownLocation };
  }

  return { created: !existing, record, isKnownLocation };
}

function computeDeviceFingerprint(userId, context) {
  const material = `${userId}|${context.deviceToken || ''}|${context.browser}|${context.os}|${context.deviceType}`;
  return crypto.createHash('sha256').update(material).digest('hex');
}

module.exports = {
  generateDeviceToken,
  normalizeDeviceToken,
  isNewDevice,
  computeTrustScore,
  loadTrustState,
  rememberTrustedDevice,
  computeDeviceFingerprint,
};
