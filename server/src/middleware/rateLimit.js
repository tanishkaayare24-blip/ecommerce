const { rateLimit } = require('express-rate-limit');
const { fail } = require('../utils/response');

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX = Number(process.env.LOGIN_RATE_LIMIT_MAX || 10);

/**
 * Brute-force protection for POST /api/auth/login.
 * Keyed by IP + email, so one attacker can't lock out every user behind a shared IP,
 * and one target email can't be hammered from a single IP.
 * Only failed attempts count toward the limit.
 */
const loginRateLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MS,
  limit: LOGIN_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.email || '').toLowerCase()}`,
  handler: (req, res) =>
    fail(res, 429, {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many login attempts. Please try again in 15 minutes.',
    }),
});

module.exports = { loginRateLimiter };
