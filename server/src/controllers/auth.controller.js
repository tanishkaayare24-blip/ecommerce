const authService = require('../services/auth.service');
const env = require('../config/env');
const { ok, created } = require('../utils/response');

const REFRESH_COOKIE = 'refresh_token';

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

function sendSession(res, { user, accessToken, refreshToken }, status = 200) {
  res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions());
  const body = { user, accessToken };
  return status === 201 ? created(res, body) : ok(res, body);
}

const authController = {
  async register(req, res) {
    const session = await authService.register(req.valid.body, { userAgent: req.get('user-agent') });
    return sendSession(res, session, 201);
  },

  async login(req, res) {
    const session = await authService.login(req.valid.body, { userAgent: req.get('user-agent') });
    return sendSession(res, session);
  },

  async refresh(req, res) {
    try {
      const session = await authService.refresh(req.cookies[REFRESH_COOKIE], {
        userAgent: req.get('user-agent'),
      });
      return sendSession(res, session);
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), maxAge: undefined });
      throw err;
    }
  },

  async logout(req, res) {
    await authService.logout(req.cookies[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), maxAge: undefined });
    return ok(res, { loggedOut: true });
  },

  async me(req, res) {
    return ok(res, await authService.me(req.user.id));
  },
};

module.exports = { authController, REFRESH_COOKIE };
