const { query } = require('../config/db');

const notificationModel = {
  async create({ userId, channel, type, subject, body, status = 'sent' }) {
    const result = await query(
      `INSERT INTO notifications (user_id, channel, type, subject, body, status)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [userId, channel, type, subject, body, status]
    );
    return result.rows[0];
  },

  async findByUser(userId, limit = 50, offset = 0) {
    const result = await query(
      `SELECT * FROM notifications
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  },

  async stats() {
    const result = await query(
      `SELECT channel, status, COUNT(*)::int AS total
       FROM notifications GROUP BY channel, status`
    );
    return result.rows;
  },
};

module.exports = notificationModel;
