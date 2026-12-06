import { randomUUID } from 'node:crypto';
import { validationResult } from 'express-validator';
import { ApiError } from '../utils/apiError.js';

const prismaErrorMessages = {
  P2000: [422, 'Some of the information provided is too long or invalid.'],
  P2002: [409, 'A record with these details already exists.'],
  P2003: [409, 'This change conflicts with related records. Refresh and try again.'],
  P2011: [422, 'Some required information is missing.'],
  P2012: [422, 'Some required information is missing.'],
  P2014: [409, 'This change conflicts with related records. Refresh and try again.'],
  P2024: [503, 'The service is temporarily unavailable. Please try again shortly.'],
  P2025: [404, 'The requested record could not be found.']
};

export const validate = (req, _res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ApiError(422, 'Please check the information provided.', errors.array()));
  }
  next();
};

export const notFound = (req, _res, next) => {
  next(new ApiError(404, 'The requested page or action was not found.'));
};

export const errorHandler = (err, req, res, _next) => {
  let statusCode = 500;
  let message = 'Something went wrong. Please try again.';
  let details;
  let errorId;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    if (statusCode === 422 && Array.isArray(err.details)) {
      details = err.details.map(({ path, param, msg }) => ({
        field: path || param,
        message: msg
      }));
    }
  } else if (Object.hasOwn(prismaErrorMessages, err?.code)) {
    [statusCode, message] = prismaErrorMessages[err.code];
  } else if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'The request could not be read. Check the information and try again.';
  }

  if (!(err instanceof ApiError)) {
    errorId = randomUUID();
    console.error('Unhandled API error', {
      errorId,
      method: req.method,
      path: req.path,
      error: err
    });
  }

  res.status(statusCode).json({
    message,
    ...(details ? { details } : {}),
    ...(errorId ? { errorId } : {})
  });
};
