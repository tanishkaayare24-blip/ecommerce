const prisma = require('../lib/prisma');

const itemInclude = {
  product: {
    select: {
      id: true,
      name: true,
      sku: true,
      price: true,
      stockQuantity: true,
      isActive: true,
      images: { select: { url: true }, orderBy: { sortOrder: 'asc' }, take: 1 },
    },
  },
};

const cartRepository = {
  async getOrCreate(userId, tx = prisma) {
    return tx.cart.upsert({ where: { userId }, update: {}, create: { userId } });
  },

  async getItems(userId, tx = prisma) {
    const cart = await tx.cart.findUnique({
      where: { userId },
      include: { items: { include: itemInclude, orderBy: { createdAt: 'asc' } } },
    });
    return cart?.items ?? [];
  },

  findItem(cartId, productId, tx = prisma) {
    return tx.cartItem.findUnique({ where: { cartId_productId: { cartId, productId } } });
  },

  upsertItem(cartId, productId, quantity, tx = prisma) {
    return tx.cartItem.upsert({
      where: { cartId_productId: { cartId, productId } },
      update: { quantity },
      create: { cartId, productId, quantity },
    });
  },

  removeItem(cartId, productId, tx = prisma) {
    return tx.cartItem.deleteMany({ where: { cartId, productId } });
  },

  async clear(userId, tx = prisma) {
    const cart = await tx.cart.findUnique({ where: { userId }, select: { id: true } });
    if (cart) await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
  },
};

module.exports = cartRepository;
