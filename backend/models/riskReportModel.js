const { query } = require('../config/db');

const riskReportModel = {
  async create({ userId, loginHistoryId, riskScore, riskLevel, riskFactors, suggestedAction }) {
    const result = await query(
      `INSERT INTO risk_reports
        (user_id, login_history_id, risk_score, risk_level, risk_factors, suggested_action)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [userId, loginHistoryId, riskScore, riskLevel, JSON.stringify(riskFactors || []), suggestedAction]
    );
    return result.rows[0];
  },

  async findByUser(userId, limit = 50, offset = 0) {
    const result = await query(
      `SELECT * FROM risk_reports
       WHERE user_id = $1
       ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  },

  async latest(userId) {
    const result = await query(
      'SELECT * FROM risk_reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
      [userId]
    );
    return result.rows[0];
  },

  async stats(userId) {
    const result = await query(
      `SELECT
         COUNT(*)::int AS total,
         AVG(risk_score)::float AS avg_score,
         COALESCE(SUM(CASE WHEN risk_level = 'low' THEN 1 ELSE 0 END), 0)::int AS low_count,
         COALESCE(SUM(CASE WHEN risk_level = 'medium' THEN 1 ELSE 0 END), 0)::int AS medium_count,
         COALESCE(SUM(CASE WHEN risk_level = 'high' THEN 1 ELSE 0 END), 0)::int AS high_count
       FROM risk_reports WHERE user_id = $1`,
      [userId]
    );
    return result.rows[0];
  },
};

module.exports = riskReportModel;
