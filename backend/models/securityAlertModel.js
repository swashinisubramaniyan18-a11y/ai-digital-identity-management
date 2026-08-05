const { query } = require('../config/db');

const securityAlertModel = {
  async create({
    userId,
    loginHistoryId,
    type,
    severity,
    title,
    message,
    deviceName,
    deviceType,
    browser,
    os,
    ipAddress,
    locationCity,
    locationCountry,
    riskScore,
  }) {
    const result = await query(
      `INSERT INTO security_alerts
        (user_id, login_history_id, type, severity, title, message,
         device_name, device_type, browser, os, ip_address,
         location_city, location_country, risk_score)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [userId, loginHistoryId, type, severity, title, message, deviceName, deviceType, browser, os, ipAddress, locationCity, locationCountry, riskScore]
    );
    return result.rows[0];
  },

  async findByUser(userId, limit = 50, offset = 0) {
    const result = await query(
      `SELECT * FROM security_alerts
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  },

  async countByUser(userId) {
    const result = await query(
      'SELECT COUNT(*)::int AS total FROM security_alerts WHERE user_id = $1',
      [userId]
    );
    return result.rows[0].total;
  },

  async unreadCount(userId) {
    const result = await query(
      `SELECT COUNT(*)::int AS total FROM security_alerts
       WHERE user_id = $1 AND is_read = FALSE`,
      [userId]
    );
    return result.rows[0].total;
  },

  async markRead(id, userId) {
    const result = await query(
      `UPDATE security_alerts SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING *`,
      [id, userId]
    );
    return result.rows[0];
  },

  async markAllRead(userId) {
    const result = await query(
      `UPDATE security_alerts SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE RETURNING id`,
      [userId]
    );
    return result.rowCount;
  },

  async listSystem(limit = 50, offset = 0) {
    const result = await query(
      `SELECT a.*, u.full_name, u.email
       FROM security_alerts a JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    return result.rows;
  },

  async countSystem() {
    const result = await query('SELECT COUNT(*)::int AS total FROM security_alerts');
    return result.rows[0].total;
  },

  async statsByType(userId) {
    const result = await query(
      `SELECT type, COUNT(*)::int AS total FROM security_alerts
       WHERE user_id = $1 GROUP BY type ORDER BY total DESC`,
      [userId]
    );
    return result.rows;
  },
};

module.exports = securityAlertModel;
