const prisma = require('../lib/prisma');
const userRepository = require('../repositories/user.repository');
const refreshTokenRepository = require('../repositories/refreshToken.repository');
const auditService = require('./audit.service');
const ApiError = require('../utils/ApiError');
const { pageMeta } = require('../utils/mappers');

const adminUserService = {
  async list(query) {
    const { items, total } = await userRepository.list(query);
    return {
      items: items.map(({ _count, ...u }) => ({ ...u, orderCount: _count.orders })),
      meta: pageMeta({ ...query, total }),
    };
  },

  /** SUPER_ADMIN only (enforced in the router). */
  async changeRole(userId, role, actor) {
    if (userId === actor.id) throw ApiError.badRequest('You cannot change your own role');
    const before = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true } });
    if (!before) throw ApiError.notFound('User not found');
    if (before.role === role) return userRepository.findById(userId);

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { id: userId }, data: { role }, select: userRepository.publicUserSelect });
      await auditService.record(
        { actorId: actor.id, action: 'USER_ROLE_CHANGED', entityType: 'User', entityId: userId, changes: { role: { from: before.role, to: role } }, ip: actor.ip },
        tx,
      );
      return u;
    });
    // Force re-login so the new role is in the next access token.
    await refreshTokenRepository.revokeAllForUser(userId);
    return updated;
  },
};

module.exports = adminUserService;
