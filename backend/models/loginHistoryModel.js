const { query } = require('../config/db');

const loginHistoryModel = {
  async create(entry) {
    const result = await query(
      `INSERT INTO login_history
        (user_id, ip_address, device_type, device_name, browser, os,
         location_city, location_country, location_lat, location_lng,
         device_token, risk_score, risk_level, status, failure_reason, session_token)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       RETURNING *`,
      [
        entry.userId,
        entry.ipAddress,
        entry.deviceType,
        entry.deviceName,
        entry.browser,
        entry.os,
        entry.locationCity,
        entry.locationCountry,
        entry.locationLat,
        entry.locationLng,
        entry.deviceToken,
        entry.riskScore || 0,
        entry.riskLevel || 'low',
        entry.status || 'pending',
        entry.failureReason || null,
        entry.sessionToken || null,
      ]
    );
    return result.rows[0];
  },

  async updateStatus(id, fields) {
    const allowed = ['status', 'failure_reason', 'risk_score', 'risk_level', 'session_token'];
    const keys = Object.keys(fields).filter((k) => allowed.includes(k));
    if (keys.length === 0) return this.findById(id);

    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const values = keys.map((k) => fields[k]);
    const result = await query(
      `UPDATE login_history SET ${sets.join(', ')} WHERE id = $${keys.length + 1} RETURNING *`,
      [...values, id]
    );
    return result.rows[0];
  },

  async findById(id) {
    const result = await query('SELECT * FROM login_history WHERE id = $1', [id]);
    return result.rows[0];
  },

  async findByUser(userId, limit = 50, offset = 0) {
    const result = await query(
      `SELECT lh.*, rr.risk_factors, rr.suggested_action AS risk_action
       FROM login_history lh
       LEFT JOIN risk_reports rr ON rr.login_history_id = lh.id
       WHERE lh.user_id = $1
       ORDER BY lh.login_timestamp DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  },

  async countByUser(userId) {
    const result = await query(
      'SELECT COUNT(*)::int AS total FROM login_history WHERE user_id = $1',
      [userId]
    );
    return result.rows[0].total;
  },

  async countFailedSince(userId, since) {
    const result = await query(
      `SELECT COUNT(*)::int AS total FROM login_history
       WHERE user_id = $1 AND status = 'failed' AND created_at >= $2`,
      [userId, since]
    );
    return result.rows[0].total;
  },

  async recentSuccessful(userId, limit = 10) {
    const result = await query(
      `SELECT * FROM login_history
       WHERE user_id = $1 AND status IN ('success', 'approved')
       ORDER BY login_timestamp DESC LIMIT $2`,
      [userId, limit]
    );
    return result.rows;
  },

  async commonLoginHour(userId) {
    const result = await query(
      `SELECT EXTRACT(HOUR FROM login_timestamp)::int AS hour, COUNT(*)::int AS total
       FROM login_history
       WHERE user_id = $1 AND status IN ('success', 'approved')
       GROUP BY hour ORDER BY total DESC LIMIT 1`,
      [userId]
    );
    return result.rows[0];
  },
};

module.exports = loginHistoryModel;
