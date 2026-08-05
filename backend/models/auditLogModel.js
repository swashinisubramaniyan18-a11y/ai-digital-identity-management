const { query } = require('../config/db');

const auditLogModel = {
  async create({ userId, action, entity, entityId, details, ipAddress, userAgent }) {
    const result = await query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, details, ip_address, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [userId, action, entity, entityId, details ? JSON.stringify(details) : null, ipAddress, userAgent]
    );
    return result.rows[0];
  },

  async findByUser(userId, limit = 100, offset = 0) {
    const result = await query(
      `SELECT * FROM audit_logs
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  },

  async findAll(limit = 100, offset = 0) {
    const result = await query(
      `SELECT al.*, u.email FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    return result.rows;
  },
};

module.exports = auditLogModel;
