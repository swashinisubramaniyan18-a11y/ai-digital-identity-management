const auditLogModel = require('../models/auditLogModel');
const { getClientIp } = require('./contextService');

async function log(req, { userId, action, entity, entityId, details }) {
  try {
    await auditLogModel.create({
      userId: userId || (req.user && req.user.id) || null,
      action,
      entity,
      entityId,
      details,
      ipAddress: req ? getClientIp(req) : null,
      userAgent: req ? req.headers['user-agent'] : null,
    });
  } catch (err) {
    console.error('[audit] failed to write log:', err.message);
  }
}

module.exports = { log };
