const prisma = require('../lib/prisma');

const detailInclude = {
  items: {
    orderBy: { id: 'asc' },
    include: {
      product: { select: { id: true, images: { select: { url: true }, orderBy: { sortOrder: 'asc' }, take: 1 } } },
    },
  },
  statusHistory: {
    orderBy: { id: 'asc' },
    include: { changedBy: { select: { id: true, name: true, role: true } } },
  },
  user: { select: { id: true, email: true, name: true } },
};

const orderRepository = {
  detailInclude,

  findById(id, tx = prisma) {
    return tx.order.findUnique({ where: { id }, include: detailInclude });
  },

  async listForUser(userId, { status, page, pageSize }) {
    const where = { userId, ...(status ? { status } : {}) };
    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { items: { select: { productName: true, quantity: true } } },
      }),
      prisma.order.count({ where }),
    ]);
    return { items, total };
  },

  createWithItems(tx, data) {
    return tx.order.create({ data, select: { id: true } });
  },

  addHistory(tx, { orderId, fromStatus, toStatus, changedById = null, note = null }) {
    return tx.orderStatusHistory.create({ data: { orderId, fromStatus, toStatus, changedById, note } });
  },
};

module.exports = orderRepository;
