const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/user.repository');
const refreshTokenRepository = require('../repositories/refreshToken.repository');
const ApiError = require('../utils/ApiError');
const {
  signAccessToken,
  generateRefreshToken,
  hashToken,
  refreshExpiryDate,
} = require('../utils/tokens');
const logger = require('../lib/logger');

const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 10;

function toPublicUser(user) {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

async function issueTokens(user, userAgent) {
  const refreshToken = generateRefreshToken();
  await refreshTokenRepository.create({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: refreshExpiryDate(),
    userAgent: userAgent?.slice(0, 255),
  });
  return { accessToken: signAccessToken(user), refreshToken };
}

const authService = {
  async register({ email, password, name }, { userAgent } = {}) {
    const normalized = email.toLowerCase();
    const existing = await userRepository.findByEmailWithPassword(normalized);
    if (existing) throw ApiError.conflict('An account with this email already exists');

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await userRepository.create({ email: normalized, name, passwordHash });
    const tokens = await issueTokens(user, userAgent);
    return { user: toPublicUser(user), ...tokens };
  },

  async login({ email, password }, { userAgent } = {}) {
    const user = await userRepository.findByEmailWithPassword(email.toLowerCase());
    // Same error for unknown email and wrong password (no account enumeration).
    const valid = user && (await bcrypt.compare(password, user.passwordHash));
    if (!valid) throw ApiError.unauthorized('Invalid email or password');

    const tokens = await issueTokens(user, userAgent);
    return { user: toPublicUser(user), ...tokens };
  },

  /**
   * Refresh-token rotation: each refresh token works once. Presenting a token that was
   * already rotated means it was probably stolen, so every session for that user is revoked.
   */
  async refresh(rawToken, { userAgent } = {}) {
    if (!rawToken) throw ApiError.unauthorized('Missing refresh token');
    const stored = await refreshTokenRepository.findByHash(hashToken(rawToken));
    if (!stored) throw ApiError.unauthorized('Invalid refresh token');

    if (stored.revokedAt) {
      logger.warn({ userId: stored.userId }, 'Refresh token reuse detected; revoking all sessions');
      await refreshTokenRepository.revokeAllForUser(stored.userId);
      throw ApiError.unauthorized('Refresh token has been revoked');
    }
    if (stored.expiresAt < new Date()) throw ApiError.unauthorized('Refresh token expired');

    await refreshTokenRepository.revoke(stored.id);
    const tokens = await issueTokens(stored.user, userAgent);
    return { user: toPublicUser(stored.user), ...tokens };
  },

  async logout(rawToken) {
    if (rawToken) await refreshTokenRepository.revokeByHash(hashToken(rawToken));
  },

  async me(userId) {
    const user = await userRepository.findById(userId);
    if (!user) throw ApiError.unauthorized('User no longer exists');
    return toPublicUser(user);
  },
};

module.exports = authService;
