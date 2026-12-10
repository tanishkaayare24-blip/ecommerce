const prisma = require('../lib/prisma');

const refreshTokenRepository = {
  create({ userId, tokenHash, expiresAt, userAgent }) {
    return prisma.refreshToken.create({ data: { userId, tokenHash, expiresAt, userAgent } });
  },

  findByHash(tokenHash) {
    return prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, email: true, name: true, role: true } } },
    });
  },

  revoke(id) {
    return prisma.refreshToken.update({ where: { id }, data: { revokedAt: new Date() } });
  },

  revokeByHash(tokenHash) {
    return prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  revokeAllForUser(userId) {
    return prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },
};

module.exports = refreshTokenRepository;
