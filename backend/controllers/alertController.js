const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const securityAlertModel = require('../models/securityAlertModel');
const auditService = require('../services/auditService');

const listAlerts = asyncHandler(async (req, res, next) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  const offset = parseInt(req.query.offset || '0', 10);
  const [rows, total, unread] = await Promise.all([
    securityAlertModel.findByUser(req.user.id, limit, offset),
    securityAlertModel.countByUser(req.user.id),
    securityAlertModel.unreadCount(req.user.id),
  ]);
  return success(res, { rows, total, unread, limit, offset });
});

const getUnreadCount = asyncHandler(async (req, res, next) => {
  const unread = await securityAlertModel.unreadCount(req.user.id);
  return success(res, { unread });
});

const markRead = asyncHandler(async (req, res, next) => {
  const id = parseInt(req.params.id, 10);
  const alert = await securityAlertModel.markRead(id, req.user.id);
  if (!alert) return next(new AppError('Alert not found', 404, 'NOT_FOUND'));
  return success(res, alert, 'Alert marked as read.');
});

const markAllRead = asyncHandler(async (req, res, next) => {
  const updated = await securityAlertModel.markAllRead(req.user.id);
  return success(res, { updated }, 'All alerts marked as read.');
});

const listSystem = asyncHandler(async (req, res, next) => {
  if (!req.user.is_owner) {
    return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));
  }
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  const offset = parseInt(req.query.offset || '0', 10);
  const [rows, total] = await Promise.all([
    securityAlertModel.listSystem(limit, offset),
    securityAlertModel.countSystem(),
  ]);
  await auditService.log(req, {
    userId: req.user.id,
    action: 'SYSTEM_ALERTS_VIEWED',
    entity: 'security_alerts',
  });
  return success(res, { rows, total, limit, offset });
});

const getStats = asyncHandler(async (req, res, next) => {
  const byType = await securityAlertModel.statsByType(req.user.id);
  const unread = await securityAlertModel.unreadCount(req.user.id);
  return success(res, { byType, unread });
});

module.exports = { listAlerts, getUnreadCount, markRead, markAllRead, listSystem, getStats };
