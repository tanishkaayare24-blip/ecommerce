const logger = require('../lib/logger');
const { money } = require('../utils/mappers');

/**
 * Email stub. In production this would enqueue a job for an email provider
 * (SES, SendGrid, ...). Here it logs the message so the automation is visible.
 */
const sent = []; // in-memory outbox, handy for tests and demos

function deliver(to, subject, body) {
  const message = { to, subject, body, at: new Date().toISOString() };
  sent.push(message);
  if (sent.length > 200) sent.shift();
  logger.info({ email: { to, subject } }, `[email stub] ${subject}`);
  if (process.env.NODE_ENV !== 'test') {
    // eslint-disable-next-line no-console
    console.log(`\n----- EMAIL (stub) -----\nTo: ${to}\nSubject: ${subject}\n\n${body}\n------------------------\n`);
  }
  return message;
}

const notificationService = {
  outbox: sent,

  orderConfirmation(order, user) {
    const lines = order.items.map((i) => `  ${i.quantity} x ${i.productName} @ $${money(i.unitPrice).toFixed(2)}`).join('\n');
    return deliver(
      user.email,
      `Order ${order.orderNumber} confirmed`,
      `Hi ${user.name},\n\nThanks for your order! We've received your payment and confirmed it.\n\n${lines}\n\nTotal: $${money(order.total).toFixed(2)}\n`,
    );
  },

  orderStatusChanged(order, user, status) {
    return deliver(user.email, `Order ${order.orderNumber} is now ${status}`, `Hi ${user.name},\n\nYour order status changed to ${status}.\n`);
  },

  orderCancelled(order, user, { refunded }) {
    return deliver(
      user.email,
      `Order ${order.orderNumber} cancelled`,
      `Hi ${user.name},\n\nYour order has been cancelled.${refunded ? ' A full refund has been issued.' : ''}\n`,
    );
  },

  lowStockAlert(products) {
    if (!products.length) return null;
    const lines = products.map((p) => `  ${p.sku} ${p.name}: ${p.stockQuantity} left (threshold ${p.lowStockThreshold})`).join('\n');
    return deliver('inventory@shop.dev', `Low stock: ${products.length} product(s)`, `These products need restocking:\n${lines}\n`);
  },
};

module.exports = notificationService;
