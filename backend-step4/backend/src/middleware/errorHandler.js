const AppError = require('../utils/AppError');
const { nodeEnv } = require('../config/env');

function notFound(req, res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Maps PostgreSQL error codes to safe client messages
function mapDbError(err) {
  switch (err.code) {
    case '23505': return new AppError(409, 'A record with these details already exists.');
    case '23P01': return new AppError(409, 'That table is no longer available for the selected time.');
    case '23503': return new AppError(400, 'A referenced record does not exist.');
    case '23514': return new AppError(400, 'One or more values are outside the allowed range.');
    case '22P02': return new AppError(400, 'Invalid input format.');
    default: return null;
  }
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const appErr = err instanceof AppError ? err : mapDbError(err);

  if (!appErr) {
    console.error(err);
    return res.status(500).json({
      error: 'Internal server error',
      ...(nodeEnv === 'development' && { debug: err.message }),
    });
  }

  res.status(appErr.statusCode).json({
    error: appErr.message,
    ...(appErr.details && { details: appErr.details }),
  });
}

module.exports = { notFound, errorHandler };
