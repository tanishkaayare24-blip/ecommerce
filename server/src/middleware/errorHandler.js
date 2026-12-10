const { Prisma } = require('@prisma/client');
const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const { fail } = require('../utils/response');
const logger = require('../lib/logger');
const env = require('../config/env');

function notFoundHandler(req, res) {
  return fail(res, 404, { code: 'NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} not found` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    err = ApiError.validation(err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      err = ApiError.conflict('A record with this value already exists', { fields: err.meta?.target });
    } else if (err.code === 'P2025') {
      err = ApiError.notFound();
    } else if (err.code === 'P2003') {
      err = ApiError.conflict('Operation violates a relation constraint');
    }
  }

  if (err.name === 'MulterError') {
    err = ApiError.badRequest(err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5 MB)' : err.message);
  }

  // Malformed JSON body from express.json()
  if (err.type === 'entity.parse.failed') {
    err = ApiError.badRequest('Malformed JSON body');
  }

  if (err instanceof ApiError) {
    return fail(res, err.status, {
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  (req.log || logger).error({ err }, 'Unhandled error');
  return fail(res, 500, {
    code: 'INTERNAL_ERROR',
    message: env.isProd ? 'Something went wrong' : err.message,
  });
}

module.exports = { errorHandler, notFoundHandler };
