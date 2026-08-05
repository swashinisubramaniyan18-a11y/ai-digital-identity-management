const { query } = require('../config/db');

const approvalLogModel = {
  async create({ loginHistoryId, userId, note }) {
    const result = await query(
      `INSERT INTO approval_logs (login_history_id, user_id, note)
       VALUES ($1,$2,$3) RETURNING *`,
      [loginHistoryId, userId, note || null]
    );
    return result.rows[0];
  },

  async findByLoginHistory(loginHistoryId) {
    const result = await query(
      'SELECT * FROM approval_logs WHERE login_history_id = $1 ORDER BY created_at DESC',
      [loginHistoryId]
    );
    return result.rows[0];
  },

  async findPending() {
    const result = await query(
      `SELECT a.*, u.full_name, u.email, lh.ip_address, lh.device_type, lh.browser,
              lh.os, lh.location_city, lh.location_country, lh.risk_score, lh.risk_level,
              lh.login_timestamp
       FROM approval_logs a
       JOIN users u ON u.id = a.user_id
       JOIN login_history lh ON lh.id = a.login_history_id
       WHERE a.status = 'pending'
       ORDER BY a.created_at DESC`
    );
    return result.rows;
  },

  async findById(id) {
    const result = await query(
      `SELECT a.*, u.full_name, u.email, lh.ip_address, lh.device_type, lh.browser,
              lh.os, lh.location_city, lh.location_country, lh.risk_score, lh.risk_level
       FROM approval_logs a
       JOIN users u ON u.id = a.user_id
       JOIN login_history lh ON lh.id = a.login_history_id
       WHERE a.id = $1`,
      [id]
    );
    return result.rows[0];
  },

  async decide(id, decision, ownerId, note) {
    const result = await query(
      `UPDATE approval_logs
       SET decision = $2,
           status = $5,
           owner_id = $3, decided_at = NOW(), note = $4
       WHERE id = $1 RETURNING *`,
      [id, decision, ownerId, note || null, decision === 'approve' ? 'approved' : 'rejected']
    );
    return result.rows[0];
  },
};

module.exports = approvalLogModel;
