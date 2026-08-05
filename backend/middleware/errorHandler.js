const AppError = require('../utils/AppError');

function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let code = err.code || 'INTERNAL_ERROR';

  if (err.name === 'SyntaxError' && err.status === 400) {
    statusCode = 400;
    message = 'Malformed JSON body';
    code = 'BAD_REQUEST';
  }

  if (err.code === '23505') {
    statusCode = 409;
    message = 'Resource already exists';
    code = 'CONFLICT';
  }

  if (err.code === '22P02' || err.code === '23503') {
    statusCode = 400;
    message = 'Invalid reference value';
    code = 'BAD_REQUEST';
  }

  if (err instanceof AppError && err.isOperational) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code;
  }

  if (statusCode >= 500) {
    console.error('[ERROR]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    code,
    details: err.details || undefined,
  });
}

module.exports = { notFound, errorHandler };
