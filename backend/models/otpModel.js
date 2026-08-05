const crypto = require('crypto');
const { query } = require('../config/db');
const env = require('../config/env');

const otpModel = {
  async create({ userId, otpCode, purpose, channel }) {
    const expiryMs = env.security.otpExpiryMinutes * 60 * 1000;
    const hash = crypto.createHash('sha256').update(otpCode).digest('hex');
    const result = await query(
      `INSERT INTO otp_codes (user_id, otp_hash, purpose, channel, expires_at)
       VALUES ($1,$2,$3,$4, NOW() + INTERVAL '${env.security.otpExpiryMinutes} minutes')
       RETURNING *`,
      [userId, hash, purpose, channel]
    );
    return result.rows[0];
  },

  async verify(userId, otpCode, purpose) {
    const hash = crypto.createHash('sha256').update(otpCode).digest('hex');
    const result = await query(
      `SELECT * FROM otp_codes
       WHERE user_id = $1 AND purpose = $2 AND is_used = FALSE
       ORDER BY created_at DESC LIMIT 1`,
      [userId, purpose]
    );

    const record = result.rows[0];
    if (!record) return null;
    if (new Date(record.expires_at) < new Date()) return null;
    if (record.otp_hash !== hash) return null;

    await query('UPDATE otp_codes SET is_used = TRUE WHERE id = $1', [record.id]);
    return record;
  },
};

module.exports = otpModel;
