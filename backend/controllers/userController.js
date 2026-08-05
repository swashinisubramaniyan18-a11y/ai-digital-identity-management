const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const userModel = require('../models/userModel');
const auditService = require('../services/auditService');

const listUsers = asyncHandler(async (req, res, next) => {
  if (!req.user.is_owner) return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));
  const users = await userModel.findAll();
  return success(res, users);
});

const toggleAccountStatus = asyncHandler(async (req, res, next) => {
  if (!req.user.is_owner) return next(new AppError('Owner privileges required', 403, 'FORBIDDEN'));
  const id = parseInt(req.params.id, 10);
  const { status } = req.body;
  if (!['active', 'blocked'].includes(status)) {
    return next(new AppError('status must be "active" or "blocked"', 400, 'VALIDATION'));
  }
  const user = await userModel.findById(id);
  if (!user) return next(new AppError('User not found', 404, 'NOT_FOUND'));
  if (user.is_owner) return next(new AppError('Cannot block another owner', 400, 'VALIDATION'));

  const updated = await userModel.update(id, { account_status: status });
  await auditService.log(req, {
    userId: req.user.id,
    action: `ACCOUNT_${status.toUpperCase()}`,
    entity: 'user',
    entityId: id,
    details: { targetEmail: user.email },
  });
  return success(res, updated, `Account ${status}.`);
});

module.exports = { listUsers, toggleAccountStatus };
