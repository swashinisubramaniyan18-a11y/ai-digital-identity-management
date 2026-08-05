const { query } = require('../config/db');

const trustedDeviceModel = {
  async upsert({ userId, deviceToken, deviceName, deviceType, browser, os, locationCity, locationCountry, biometricEnrolled }) {
    const result = await query(
      `INSERT INTO trusted_devices
        (user_id, device_token, device_name, device_type, browser, os,
         location_city, location_country, biometric_enrolled, trust_score, login_count, last_used)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, 60, 1, NOW())
       ON CONFLICT (user_id, device_token) DO UPDATE SET
         device_name = EXCLUDED.device_name,
         device_type = EXCLUDED.device_type,
         browser = EXCLUDED.browser,
         os = EXCLUDED.os,
         location_city = EXCLUDED.location_city,
         location_country = EXCLUDED.location_country,
         biometric_enrolled = EXCLUDED.biometric_enrolled,
         login_count = trusted_devices.login_count + 1,
         last_used = NOW()
       RETURNING *`,
      [userId, deviceToken, deviceName, deviceType, browser, os, locationCity, locationCountry, !!biometricEnrolled]
    );
    return result.rows[0];
  },

  async updateTrustScore(id, userId, trustScore) {
    const result = await query(
      'UPDATE trusted_devices SET trust_score = $3 WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, userId, trustScore]
    );
    return result.rows[0];
  },

  async findByToken(userId, deviceToken) {
    const result = await query(
      'SELECT * FROM trusted_devices WHERE user_id = $1 AND device_token = $2',
      [userId, deviceToken]
    );
    return result.rows[0];
  },

  async findByUser(userId) {
    const result = await query(
      'SELECT * FROM trusted_devices WHERE user_id = $1 ORDER BY last_used DESC',
      [userId]
    );
    return result.rows;
  },

  async findByBrowserOs(userId, browser, os) {
    const result = await query(
      `SELECT * FROM trusted_devices
       WHERE user_id = $1 AND browser = $2 AND os = $3 AND is_trusted = TRUE`,
      [userId, browser, os]
    );
    return result.rows[0];
  },

  async remove(id, userId) {
    const result = await query(
      'DELETE FROM trusted_devices WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId]
    );
    return result.rows[0] || null;
  },

  async updateBiometric(id, userId, enrolled) {
    const result = await query(
      'UPDATE trusted_devices SET biometric_enrolled = $3, last_used = NOW() WHERE id = $1 AND user_id = $2 RETURNING *',
      [id, userId, enrolled]
    );
    return result.rows[0];
  },
};

module.exports = trustedDeviceModel;
