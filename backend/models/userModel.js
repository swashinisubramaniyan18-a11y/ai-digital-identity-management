const { query, transaction } = require('../config/db');

const userModel = {
  async create({ fullName, email, passwordHash, phone }) {
    const result = await query(
      `INSERT INTO users (full_name, email, password_hash, phone)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [fullName, email, passwordHash, phone || null]
    );
    return result.rows[0];
  },

  async findByEmail(email) {
    const result = await query('SELECT * FROM users WHERE email = $1', [email]);
    return result.rows[0];
  },

  async findById(id) {
    const result = await query('SELECT * FROM users WHERE id = $1', [id]);
    return result.rows[0];
  },

  async findAll() {
    const result = await query(
      `SELECT id, full_name, email, phone, role, is_owner, account_status,
              is_email_verified, is_phone_verified, totp_enabled, created_at
       FROM users ORDER BY id`
    );
    return result.rows;
  },

  async update(id, fields) {
    const allowed = [
      'full_name',
      'phone',
      'account_status',
      'is_email_verified',
      'is_phone_verified',
      'totp_enabled',
      'totp_secret',
      'security_pin_hash',
      'password_hash',
      'failed_attempts',
      'locked_until',
      'notification_prefs',
    ];
    const keys = Object.keys(fields).filter((k) => allowed.includes(k));
    if (keys.length === 0) return this.findById(id);

    const sets = keys.map((k, i) => `${this.toSnake(k)} = $${i + 1}`);
    const values = keys.map((k) => fields[k]);
    const result = await query(
      `UPDATE users SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${keys.length + 1} RETURNING *`,
      [...values, id]
    );
    return result.rows[0];
  },

  async recordFailedAttempt(id) {
    const result = await query(
      `UPDATE users
       SET failed_attempts = failed_attempts + 1,
           locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN NOW() + INTERVAL '15 minutes' ELSE locked_until END
       WHERE id = $1 RETURNING failed_attempts, locked_until`,
      [id]
    );
    return result.rows[0];
  },

  async recordFailedOtpAttempt(id) {
    const result = await query(
      `UPDATE users
       SET failed_attempts = failed_attempts + 1,
           locked_until = CASE WHEN failed_attempts + 1 >= 3 THEN NOW() + INTERVAL '15 minutes' ELSE locked_until END
       WHERE id = $1 RETURNING failed_attempts, locked_until`,
      [id]
    );
    return result.rows[0];
  },

  async resetFailedAttempts(id) {
    await query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [id]);
  },

  async findOwner() {
    const result = await query('SELECT * FROM users WHERE is_owner = TRUE ORDER BY id LIMIT 1');
    return result.rows[0];
  },

  toSnake(camel) {
    return camel.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
  },
};

module.exports = userModel;
