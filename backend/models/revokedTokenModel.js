const crypto = require('crypto');
const { query } = require('../config/db');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const revokedTokenModel = {
  async revoke(token, userId) {
    if (!token || typeof token !== 'string') return null;
    const tokenHash = hashToken(token);
    await query(
      'INSERT INTO revoked_tokens (token_hash, user_id) VALUES ($1, $2) ON CONFLICT (token_hash) DO NOTHING',
      [tokenHash, userId || null]
    );
    return tokenHash;
  },

  async isRevoked(token) {
    if (!token || typeof token !== 'string') return false;
    const result = await query('SELECT 1 FROM revoked_tokens WHERE token_hash = $1', [hashToken(token)]);
    return result.rows.length > 0;
  },
};

module.exports = revokedTokenModel;
