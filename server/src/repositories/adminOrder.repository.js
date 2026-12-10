const prisma = require('../lib/prisma');

/**
 * Admin order list.
 *
 * BASELINE (Phase 6) implementation on purpose: OFFSET pagination + COUNT(*), and the
 * customer and items are loaded with one query *per order* (the classic N+1).
 * Phase 7 benchmarks this, then replaces it.
 */
function buildWhere({ status, from, to, customer, q }) {
  return {
    ...(status ? { status } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: endOfDay(to) } : {}) } } : {}),
    ...(customer ? { user: { OR: [{ email: { contains: customer } }, { name: { contains: customer } }] } } : {}),
    ...(q ? { orderNumber: { contains: q } } : {}),
  };
}

function endOfDay(d) {
  const e = new Date(d);
  e.setUTCHours(23, 59, 59, 999);
  return e;
}

const adminOrderRepository = {
  buildWhere,

  async list(params) {
    const where = buildWhere(params);
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      prisma.order.count({ where }),
    ]);

    for (const order of orders) {
      order.user = await prisma.user.findUnique({
        where: { id: order.userId },
        select: { id: true, name: true, email: true },
      });
      order.items = await prisma.orderItem.findMany({ where: { orderId: order.id } });
    }
    return { items: orders, total };
  },
};

module.exports = adminOrderRepository;
