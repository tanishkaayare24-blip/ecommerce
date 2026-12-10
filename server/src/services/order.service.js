const crypto = require('crypto');
const prisma = require('../lib/prisma');
const env = require('../config/env');
const logger = require('../lib/logger');
const ApiError = require('../utils/ApiError');
const orderRepository = require('../repositories/order.repository');
const inventoryRepository = require('../repositories/inventory.repository');
const auditService = require('./audit.service');
const notificationService = require('./notification.service');
const { calculateTotals, lineTotal } = require('../utils/pricing');
const { toOrderSummary, toOrderDetail } = require('../utils/orderMappers');
const { invalidateProducts } = require('../lib/cache');
const { pageMeta } = require('../utils/mappers');

/** Allowed status transitions (state machine). */
const TRANSITIONS = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const TX_OPTIONS = { timeout: 15000, maxWait: 10000 };

function generateOrderNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `ORD-${date}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

/**
 * Apply one status change inside a transaction, including its automatic side effects:
 *  - CANCELLED -> restock every line (auto-restock) and refund if it was paid
 *  - every change -> order_status_history row + audit_logs row (when a person did it)
 * Guarded by `WHERE status = <current>` so two concurrent changes can't both win.
 */
async function applyTransition(tx, order, toStatus, { actorId = null, note = null, ip = null } = {}) {
  if (!TRANSITIONS[order.status].includes(toStatus)) {
    throw ApiError.conflict(`Cannot change order ${order.orderNumber} from ${order.status} to ${toStatus}`);
  }
  if (toStatus === 'CONFIRMED' && order.paymentStatus !== 'PAID') {
    throw ApiError.conflict(`Order ${order.orderNumber} has not been paid yet`);
  }

  const refunded = toStatus === 'CANCELLED' && order.paymentStatus === 'PAID';
  const updated = await tx.order.updateMany({
    where: { id: order.id, status: order.status },
    data: { status: toStatus, ...(refunded ? { paymentStatus: 'REFUNDED' } : {}) },
  });
  if (updated.count !== 1) throw ApiError.conflict('Order was changed by someone else. Please reload.');

  if (toStatus === 'CANCELLED') {
    for (const item of order.items) {
      if (item.productId) await inventoryRepository.increment(tx, item.productId, item.quantity);
    }
  }

  await orderRepository.addHistory(tx, {
    orderId: order.id,
    fromStatus: order.status,
    toStatus,
    changedById: actorId,
    note,
  });

  if (actorId) {
    await auditService.record(
      {
        actorId,
        action: 'ORDER_STATUS_CHANGED',
        entityType: 'Order',
        entityId: order.id,
        changes: { from: order.status, to: toStatus, ...(refunded ? { refunded: true } : {}), ...(note ? { note } : {}) },
        ip,
      },
      tx,
    );
  }
  return { refunded };
}

function notifyStatusChange(order, toStatus, { refunded }) {
  try {
    if (toStatus === 'CANCELLED') notificationService.orderCancelled(order, order.user, { refunded });
    else notificationService.orderStatusChanged(order, order.user, toStatus);
  } catch (err) {
    logger.error({ err }, 'Failed to send status notification');
  }
}

async function loadOwnedOrder(userId, orderId) {
  const order = await orderRepository.findById(orderId);
  // 404 (not 403) for other people's orders so order ids can't be probed.
  if (!order || order.userId !== userId) throw ApiError.notFound('Order not found');
  return order;
}

const orderService = {
  TRANSITIONS,

  /**
   * Checkout = one DB transaction:
   *   lock product rows -> validate stock -> decrement stock -> create order + items
   *   (price snapshot) + first history row -> clear cart.
   * Any failure rolls everything back, so stock is never lost and the cart is untouched.
   */
  async checkout(userId, shipping) {
    const { orderId, newlyLowStock, productIds } = await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findUnique({ where: { userId }, include: { items: { orderBy: { id: 'asc' } } } });
      if (!cart || cart.items.length === 0) throw ApiError.badRequest('Your cart is empty');

      // 1. Lock + validate
      const products = await inventoryRepository.lockProducts(tx, cart.items.map((i) => i.productId));
      const byId = new Map(products.map((p) => [p.id, p]));
      const problems = [];
      for (const item of cart.items) {
        const p = byId.get(item.productId);
        if (!p || !p.isActive) {
          problems.push({ productId: item.productId, name: p?.name ?? 'Unknown product', requested: item.quantity, available: 0 });
        } else if (p.stockQuantity < item.quantity) {
          problems.push({ productId: p.id, name: p.name, requested: item.quantity, available: p.stockQuantity });
        }
      }
      if (problems.length) throw ApiError.insufficientStock(problems);

      // 2. Decrement (atomic + conditional, so it is safe even without the lock)
      for (const item of cart.items) {
        const ok = await inventoryRepository.decrement(tx, item.productId, item.quantity);
        if (!ok) {
          const p = byId.get(item.productId);
          throw ApiError.insufficientStock([{ productId: p.id, name: p.name, requested: item.quantity, available: 0 }]);
        }
      }

      // 3. Order + items with a price snapshot taken from the locked rows
      const lines = cart.items.map((item) => {
        const p = byId.get(item.productId);
        return {
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          unitPrice: Number(p.price),
          quantity: item.quantity,
          lineTotal: lineTotal(p.price, item.quantity),
        };
      });
      const totals = calculateTotals(lines);
      const order = await orderRepository.createWithItems(tx, {
        orderNumber: generateOrderNumber(),
        userId,
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        tax: totals.tax,
        total: totals.total,
        shippingName: shipping.name,
        shippingLine1: shipping.line1,
        shippingCity: shipping.city,
        shippingPostcode: shipping.postcode,
        shippingCountry: shipping.country,
        items: { create: lines },
        statusHistory: { create: { fromStatus: null, toStatus: 'PENDING', note: 'Order placed' } },
      });

      // 4. Clear cart
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      // 5. Automation: low-stock flagging (flag itself is set by the decrement statement)
      const low = await inventoryRepository.findLowStock(tx, lines.map((l) => l.productId));
      const newly = low.filter((p) => !byId.get(p.id).isLowStock);
      for (const p of newly) {
        await auditService.record(
          { actorId: null, action: 'PRODUCT_LOW_STOCK', entityType: 'Product', entityId: p.id, changes: { stockQuantity: p.stockQuantity, threshold: p.lowStockThreshold } },
          tx,
        );
      }
      return { orderId: order.id, newlyLowStock: newly, productIds: lines.map((l) => l.productId) };
    }, TX_OPTIONS);

    invalidateProducts(productIds); // stock shown on product pages changed
    if (newlyLowStock.length) notificationService.lowStockAlert(newlyLowStock);
    return toOrderDetail(await orderRepository.findById(orderId));
  },

  /**
   * Mock payment. Card numbers ending in 0002 are declined (like Stripe's test card).
   * Automation: a successful payment auto-confirms the order and sends the confirmation email.
   */
  async pay(userId, orderId, { cardNumber }) {
    const order = await loadOwnedOrder(userId, orderId);
    if (order.paymentStatus === 'PAID') throw ApiError.conflict('This order has already been paid');
    if (order.status !== 'PENDING') throw ApiError.conflict(`A ${order.status.toLowerCase()} order cannot be paid`);

    const digits = cardNumber.replace(/\D/g, '');
    if (digits.endsWith('0002')) {
      await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: 'FAILED' } });
      throw new ApiError(402, 'PAYMENT_DECLINED', 'Your card was declined. Try another card (mock: any number not ending in 0002).');
    }

    await prisma.$transaction(async (tx) => {
      const paid = await tx.order.updateMany({
        where: { id: order.id, status: 'PENDING', paymentStatus: { in: ['UNPAID', 'FAILED'] } },
        data: { paymentStatus: 'PAID', paidAt: new Date(), paymentReference: `MOCK-${crypto.randomBytes(6).toString('hex').toUpperCase()}` },
      });
      if (paid.count !== 1) throw ApiError.conflict('Order changed during payment. Please reload.');

      if (env.AUTO_CONFIRM_PAID_ORDERS) {
        await applyTransition(tx, { ...order, paymentStatus: 'PAID' }, 'CONFIRMED', {
          actorId: null,
          note: 'Auto-confirmed after successful payment',
        });
      }
    }, TX_OPTIONS);

    const fresh = await orderRepository.findById(order.id);
    try {
      notificationService.orderConfirmation(fresh, fresh.user);
    } catch (err) {
      logger.error({ err }, 'Failed to send confirmation email');
    }
    return toOrderDetail(fresh);
  },

  async cancelByCustomer(userId, orderId, ip) {
    const order = await loadOwnedOrder(userId, orderId);
    if (order.status !== 'PENDING') {
      throw ApiError.conflict('Only pending orders can be cancelled. Contact support for help with this order.');
    }
    return this.transition(order.id, 'CANCELLED', { actorId: userId, note: 'Cancelled by customer', ip });
  },

  /** Change one order's status (admin or system). */
  async transition(orderId, toStatus, ctx = {}) {
    let result;
    let order;
    await prisma.$transaction(async (tx) => {
      order = await orderRepository.findById(orderId, tx);
      if (!order) throw ApiError.notFound('Order not found');
      result = await applyTransition(tx, order, toStatus, ctx);
    }, TX_OPTIONS);
    if (toStatus === 'CANCELLED') invalidateProducts(order.items.map((i) => i.productId).filter(Boolean));
    notifyStatusChange(order, toStatus, result);
    return toOrderDetail(await orderRepository.findById(orderId));
  },

  /** Bulk status update: each order is its own transaction; failures are reported, not fatal. */
  async bulkTransition(orderIds, toStatus, ctx = {}) {
    const succeeded = [];
    const failed = [];
    for (const id of orderIds) {
      try {
        await this.transition(id, toStatus, ctx);
        succeeded.push(id);
      } catch (err) {
        failed.push({ id, reason: err.message });
      }
    }
    return { succeeded, failed };
  },

  async listForUser(userId, query) {
    const { items, total } = await orderRepository.listForUser(userId, query);
    return { items: items.map(toOrderSummary), meta: pageMeta({ ...query, total }) };
  },

  async getForUser(userId, orderId) {
    return toOrderDetail(await loadOwnedOrder(userId, orderId));
  },

  async getById(orderId) {
    const order = await orderRepository.findById(orderId);
    if (!order) throw ApiError.notFound('Order not found');
    return toOrderDetail(order);
  },
};

module.exports = orderService;
