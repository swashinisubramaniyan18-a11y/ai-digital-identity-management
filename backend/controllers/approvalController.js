const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const approvalLogModel = require('../models/approvalLogModel');
const loginHistoryModel = require('../models/loginHistoryModel');
const userModel = require('../models/userModel');
const { sendAlert } = require('../services/notificationService');
const auditService = require('../services/auditService');

const listPending = asyncHandler(async (req, res, next) => {
  if (!req.user.is_owner) {
    return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));
  }
  const pending = await approvalLogModel.findPending();
  return success(res, pending);
});

const decide = asyncHandler(async (req, res, next) => {
  if (!req.user.is_owner) {
    return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));
  }
  const id = parseInt(req.params.id, 10);
  const { decision, note } = req.body;
  if (!['approve', 'reject'].includes(decision)) {
    return next(new AppError('decision must be "approve" or "reject"', 400, 'VALIDATION'));
  }

  const approval = await approvalLogModel.findById(id);
  if (!approval) return next(new AppError('Approval request not found', 404, 'NOT_FOUND'));
  if (approval.status !== 'pending') {
    return next(new AppError('This request was already decided', 409, 'ALREADY_DECIDED'));
  }

  await approvalLogModel.decide(id, decision, req.user.id, note);

  const targetUser = await userModel.findById(approval.user_id);
  if (!targetUser) return next(new AppError('Target user not found', 404, 'NOT_FOUND'));

  if (decision === 'approve') {
    await loginHistoryModel.updateStatus(approval.login_history_id, {
      status: 'approved',
    });
    await sendAlert({
      user: targetUser,
      type: 'approval',
      subject: 'Your login was approved',
      html: `<p>An owner approved your high-risk sign-in from ${approval.location_city}, ${approval.location_country}.</p>`,
      smsText: 'AI Identity: your high-risk sign-in was approved.',
      pushTitle: 'Login approved',
      pushBody: 'Your high-risk sign-in was approved.',
    });
    await auditService.log(req, {
      userId: req.user.id,
      action: 'APPROVAL_GRANTED',
      entity: 'approval_logs',
      entityId: id,
      details: { targetUserId: targetUser.id },
    });
    return success(res, null, 'Login approved. The user can now sign in.');
  }

  // reject
  await loginHistoryModel.updateStatus(approval.login_history_id, {
    status: 'blocked',
    failure_reason: note || 'Rejected by owner',
  });
  await sendAlert({
    user: targetUser,
    type: 'approval',
    subject: 'Your login was rejected',
    html: `<p>An owner rejected your high-risk sign-in from ${approval.location_city}, ${approval.location_country}. If this was you, contact the security team.</p>`,
    smsText: 'AI Identity: your high-risk sign-in was rejected.',
    pushTitle: 'Login rejected',
    pushBody: 'Your high-risk sign-in was rejected by an owner.',
  });
  await auditService.log(req, {
    userId: req.user.id,
    action: 'APPROVAL_REJECTED',
    entity: 'approval_logs',
    entityId: id,
    details: { targetUserId: targetUser.id },
  });
  return success(res, null, 'Login rejected and account login attempt blocked.');
});

module.exports = { listPending, decide };
