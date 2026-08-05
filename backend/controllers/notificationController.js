const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const notificationModel = require('../models/notificationModel');
const auditService = require('../services/auditService');

const listNotifications = asyncHandler(async (req, res, next) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  const offset = parseInt(req.query.offset || '0', 10);
  const rows = await notificationModel.findByUser(req.user.id, limit, offset);
  return success(res, rows);
});

const testChannels = asyncHandler(async (req, res, next) => {
  const { sendAlert } = require('../services/notificationService');
  const results = await sendAlert({
    user: req.user,
    type: 'info',
    subject: 'Notification channels test',
    html: '<p>This is a test notification from AI Digital Identity.</p>',
    smsText: 'AI Identity: notification channel test.',
    pushTitle: 'Test notification',
    pushBody: 'Notification channels are working.',
  });
  await auditService.log(req, {
    userId: req.user.id,
    action: 'NOTIFICATION_TEST',
    entity: 'notifications',
    details: results,
  });
  return success(res, results, 'Test notifications attempted.');
});

module.exports = { listNotifications, testChannels };
