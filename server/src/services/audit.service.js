const prisma = require('../lib/prisma');
const logger = require('../lib/logger');

/**
 * Records "who changed what". Accepts an optional transaction client so audit rows
 * commit/rollback together with the change they describe.
 */
const auditService = {
  async record({ actorId, action, entityType, entityId, changes, ip }, tx = prisma) {
    try {
      await tx.auditLog.create({
        data: {
          actorId: actorId ?? null,
          action,
          entityType,
          entityId: entityId != null ? String(entityId) : null,
          changes: changes ?? undefined,
          ipAddress: ip ?? null,
        },
      });
    } catch (err) {
      if (tx !== prisma) throw err; // inside a transaction: fail the whole thing
      logger.error({ err, action, entityType, entityId }, 'Failed to write audit log');
    }
  },

  async list({ actorId, entityType, action, page, pageSize }) {
    const where = {
      ...(actorId ? { actorId } : {}),
      ...(entityType ? { entityType } : {}),
      ...(action ? { action } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, email: true, name: true } } },
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.auditLog.count({ where }),
    ]);
    return { items, total };
  },
};

module.exports = auditService;
