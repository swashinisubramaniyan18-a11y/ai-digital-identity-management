const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { query } = require('../config/db');
const auditService = require('../services/auditService');

const overview = asyncHandler(async (req, res, next) => {
  const userStats = await query(
    `SELECT
       COUNT(*)::int AS total_users,
       COUNT(*) FILTER (WHERE account_status = 'blocked')::int AS blocked_users
     FROM users`
  );
  const loginStats = await query(
    `SELECT
       COUNT(*)::int AS total_logins,
       COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
       COUNT(*) FILTER (WHERE status = 'blocked')::int AS blocked,
       COUNT(*) FILTER (WHERE risk_level = 'high')::int AS high_risk,
       ROUND(AVG(risk_score))::int AS avg_risk
     FROM login_history`
  );
  const riskTrend = await query(
    `SELECT DATE_TRUNC('day', created_at)::date AS day,
            ROUND(AVG(risk_score))::int AS avg_score,
            COUNT(*)::int AS attempts
     FROM login_history
     WHERE created_at >= NOW() - INTERVAL '14 days'
     GROUP BY day ORDER BY day`
  );
  const topLocations = await query(
    `SELECT COALESCE(NULLIF(location_city,''), 'Unknown') AS city,
            COALESCE(NULLIF(location_country,''), 'Unknown') AS country,
            COUNT(*)::int AS total
     FROM login_history
     GROUP BY city, country ORDER BY total DESC LIMIT 6`
  );
  const deviceBreakdown = await query(
    `SELECT COALESCE(device_type, 'Unknown') AS device_type, COUNT(*)::int AS total
     FROM login_history GROUP BY device_type ORDER BY total DESC`
  );
  const riskLevelBreakdown = await query(
    `SELECT COALESCE(risk_level, 'unknown') AS risk_level, COUNT(*)::int AS total
     FROM login_history GROUP BY risk_level ORDER BY total DESC`
  );
  const statusBreakdown = await query(
    `SELECT COALESCE(status, 'unknown') AS status, COUNT(*)::int AS total
     FROM login_history GROUP BY status ORDER BY total DESC`
  );
  const loginActivity = await query(
    `SELECT DATE_TRUNC('day', login_timestamp)::date AS day,
            COUNT(*) FILTER (WHERE status IN ('success', 'approved'))::int AS successful,
            COUNT(*) FILTER (WHERE status NOT IN ('success', 'approved'))::int AS other
     FROM login_history
     WHERE login_timestamp >= NOW() - INTERVAL '14 days'
     GROUP BY day ORDER BY day`
  );
  const auditCount = await query(
    `SELECT COUNT(*)::int AS total FROM audit_logs WHERE created_at >= NOW() - INTERVAL '7 days'`
  );

  await auditService.log(req, { userId: req.user.id, action: 'REPORT_OVERVIEW_VIEWED', entity: 'reports' });

  return success(res, {
    users: userStats.rows[0],
    logins: loginStats.rows[0],
    riskTrend: riskTrend.rows,
    topLocations: topLocations.rows,
    deviceBreakdown: deviceBreakdown.rows,
    riskLevelBreakdown: riskLevelBreakdown.rows,
    statusBreakdown: statusBreakdown.rows,
    loginActivity: loginActivity.rows,
    auditLast7Days: auditCount.rows[0].total,
  });
});

const download = asyncHandler(async (req, res, next) => {
  const { type = 'login_history' } = req.query;
  let rows = [];

  if (type === 'login_history') {
    const r = await query(
      `SELECT lh.id, u.email, lh.login_timestamp, lh.ip_address, lh.device_type, lh.browser,
              lh.os, lh.location_city, lh.location_country, lh.risk_score, lh.risk_level, lh.status
       FROM login_history lh JOIN users u ON u.id = lh.user_id
       ORDER BY lh.login_timestamp DESC LIMIT 1000`
    );
    rows = r.rows;
  } else if (type === 'risk_reports') {
    const r = await query(
      `SELECT r.id, u.email, r.risk_score, r.risk_level, r.risk_factors, r.suggested_action, r.created_at
       FROM risk_reports r JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC LIMIT 1000`
    );
    rows = r.rows;
  } else if (type === 'audit_logs') {
    const r = await query(
      `SELECT al.id, u.email, al.action, al.entity, al.entity_id, al.details, al.ip_address, al.created_at
       FROM audit_logs al LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.created_at DESC LIMIT 1000`
    );
    rows = r.rows;
  } else {
    return res.status(400).json({ success: false, message: 'Unsupported report type', code: 'VALIDATION' });
  }

  await auditService.log(req, {
    userId: req.user.id,
    action: 'REPORT_DOWNLOADED',
    entity: 'reports',
    details: { type },
  });

  const format = (req.query.format || 'json').toLowerCase();
  if (format === 'csv') {
    const headers = Object.keys(rows[0] || {});
    const escape = (v) => `"${String(v === null || v === undefined ? '' : v).replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-${Date.now()}.csv"`);
    return res.send(csv);
  }

  return success(res, rows);
});

module.exports = { overview, download };
