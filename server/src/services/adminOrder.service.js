const adminOrderRepository = require('../repositories/adminOrder.repository');
const orderService = require('./order.service');
const { toOrderSummary } = require('../utils/orderMappers');
const { pageMeta } = require('../utils/mappers');

const adminOrderService = {
  async list(query) {
    const { items, total, nextCursor } = await adminOrderRepository.list(query);
    return { items: items.map(toOrderSummary), meta: { ...pageMeta({ ...query, total }), nextCursor } };
  },

  get(id) {
    return orderService.getById(id);
  },

  updateStatus(id, { status, note }, actor) {
    return orderService.transition(id, status, { actorId: actor.id, note, ip: actor.ip });
  },

  bulkUpdateStatus({ orderIds, status, note }, actor) {
    return orderService.bulkTransition([...new Set(orderIds)], status, {
      actorId: actor.id,
      note: note || 'Bulk update',
      ip: actor.ip,
    });
  },
};

module.exports = adminOrderService;
