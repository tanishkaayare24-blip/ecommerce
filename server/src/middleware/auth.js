const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');

/**
 * Requires a valid `Authorization: Bearer <access token>` header.
 * Sets req.user = { id, role, email }.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(ApiError.unauthorized());

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: Number(payload.sub), role: payload.role, email: payload.email };
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token';
    return next(ApiError.unauthorized(message));
  }
}

/** Like authenticate, but anonymous requests pass through with req.user undefined. */
function optionalAuthenticate(req, res, next) {
  if (!req.headers.authorization) return next();
  return authenticate(req, res, next);
}

/**
 * Role check. Use after authenticate:
 *   router.use(authenticate, authorize('ADMIN', 'SUPER_ADMIN'))
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    return next();
  };
}

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

module.exports = { authenticate, optionalAuthenticate, authorize, ADMIN_ROLES };
