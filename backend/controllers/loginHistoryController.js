const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const loginHistoryModel = require('../models/loginHistoryModel');
const userModel = require('../models/userModel');
const { query } = require('../config/db');
const auditService = require('../services/auditService');

const getHistory = asyncHandler(async (req, res, next) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  const offset = parseInt(req.query.offset || '0', 10);
  const [rows, total] = await Promise.all([
    loginHistoryModel.findByUser(req.user.id, limit, offset),
    loginHistoryModel.countByUser(req.user.id),
  ]);
  return success(res, { rows, total, limit, offset });
});

const getStats = asyncHandler(async (req, res, next) => {
  const history = await loginHistoryModel.findByUser(req.user.id, 500);
  const total = history.length;
  const successCount = history.filter((h) => ['success', 'approved'].includes(h.status)).length;
  const failedCount = history.filter((h) => h.status === 'failed').length;
  const blockedCount = history.filter((h) => h.status === 'blocked').length;
  const avgRisk = total ? Math.round(history.reduce((s, h) => s + h.risk_score, 0) / total) : 0;

  const last7 = history.filter(
    (h) => new Date(h.login_timestamp) >= new Date(Date.now() - 7 * 24 * 3600 * 1000)
  ).length;

  await auditService.log(req, {
    userId: req.user.id,
    action: 'HISTORY_STATS_VIEWED',
    entity: 'login_history',
  });

  return success(res, { total, successCount, failedCount, blockedCount, avgRisk, last7 });
});

const getSystemStats = asyncHandler(async (req, res, next) => {
  if (!req.user.is_owner) return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));

  const [usersRes, loginsRes, highRes, pendingRes, recentRes] = await Promise.all([
    query('SELECT COUNT(*)::int AS total FROM users'),
    query('SELECT COUNT(*)::int AS total FROM login_history'),
    query("SELECT COUNT(*)::int AS total FROM login_history WHERE risk_level = 'high'"),
    query("SELECT COUNT(*)::int AS total FROM login_history WHERE status = 'pending_approval'"),
    query(
      `SELECT lh.id, lh.user_id, lh.login_timestamp, lh.device_type, lh.browser, lh.os,
              lh.location_city, lh.location_country, lh.risk_score, lh.risk_level, lh.status,
              u.full_name, u.email
       FROM login_history lh JOIN users u ON u.id = lh.user_id
       ORDER BY lh.login_timestamp DESC LIMIT 10`
    ),
  ]);

  return success(res, {
    totalUsers: usersRes.rows[0].total,
    totalLogins: loginsRes.rows[0].total,
    highRiskCount: highRes.rows[0].total,
    pendingApprovals: pendingRes.rows[0].total,
    recentActivity: recentRes.rows,
  });
});

module.exports = { getHistory, getStats, getSystemStats };
