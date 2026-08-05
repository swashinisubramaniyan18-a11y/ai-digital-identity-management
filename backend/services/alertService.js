const securityAlertModel = require('../models/securityAlertModel');

const ALERT_TYPES = {
  SUCCESSFUL_LOGIN: { type: 'successful_login', severity: 'low' },
  NEW_DEVICE: { type: 'new_device', severity: 'medium' },
  HIGH_RISK_LOGIN: { type: 'high_risk_login', severity: 'high' },
  FAILED_LOGIN: { type: 'failed_login', severity: 'medium' },
  UNUSUAL_ACTIVITY: { type: 'unusual_activity', severity: 'medium' },
};

function recordAlert({
  userId,
  loginHistoryId,
  type,
  severity,
  title,
  message,
  context = {},
  riskScore,
}) {
  return securityAlertModel.create({
    userId,
    loginHistoryId,
    type,
    severity,
    title,
    message,
    deviceName: context.deviceName,
    deviceType: context.deviceType,
    browser: context.browser,
    os: context.os,
    ipAddress: context.ipAddress,
    locationCity: context.locationCity,
    locationCountry: context.locationCountry,
    riskScore,
  });
}

module.exports = { recordAlert, ALERT_TYPES };
