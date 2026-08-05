const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const riskReportModel = require('../models/riskReportModel');
const trustedDeviceModel = require('../models/trustedDeviceModel');
const loginHistoryModel = require('../models/loginHistoryModel');
const auditService = require('../services/auditService');

const getCurrentRisk = asyncHandler(async (req, res, next) => {
  const latest = await riskReportModel.latest(req.user.id);
  const stats = await riskReportModel.stats(req.user.id);

  let deviceTrust = null;
  if (latest && latest.login_history_id) {
    const loginRecord = await loginHistoryModel.findById(latest.login_history_id);
    if (loginRecord) {
      const knownDevice = loginRecord.device_token
        ? await trustedDeviceModel.findByToken(req.user.id, loginRecord.device_token)
        : null;
      const factors = Array.isArray(latest.risk_factors) ? latest.risk_factors : [];
      deviceTrust = {
        known: !!knownDevice,
        isNewDevice: !!factors.some((f) => f.code === 'NEW_DEVICE') || (!knownDevice && !!loginRecord.device_token),
        trustScore: knownDevice ? knownDevice.trust_score ?? 0 : 0,
        deviceName: knownDevice ? knownDevice.device_name : loginRecord.device_name,
        deviceType: loginRecord.device_type,
        browser: loginRecord.browser,
        os: loginRecord.os,
        locationCity: loginRecord.location_city,
        locationCountry: loginRecord.location_country,
        ipAddress: loginRecord.ip_address,
      };
    }
  }

  if (!latest) {
    return success(res, { latest: null, stats, deviceTrust: null }, 'No risk reports yet');
  }
  return success(res, { latest, stats, deviceTrust });
});

const getRiskHistory = asyncHandler(async (req, res, next) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  const offset = parseInt(req.query.offset || '0', 10);
  const reports = await riskReportModel.findByUser(req.user.id, limit, offset);
  await auditService.log(req, {
    userId: req.user.id,
    action: 'RISK_HISTORY_VIEWED',
    entity: 'risk_reports',
  });
  return success(res, reports);
});

const getAllRiskReports = asyncHandler(async (req, res, next) => {
  if (!req.user.is_owner) {
    return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));
  }
  const { query } = require('../config/db');
  const limit = Math.min(parseInt(req.query.limit || '100', 10), 500);
  const offset = parseInt(req.query.offset || '0', 10);
  const result = await query(
    `SELECT r.*, u.email, u.full_name
     FROM risk_reports r JOIN users u ON u.id = r.user_id
     ORDER BY r.created_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return success(res, result.rows);
});

module.exports = { getCurrentRisk, getRiskHistory, getAllRiskReports };
