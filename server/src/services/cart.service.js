const prisma = require('../lib/prisma');
const cartRepository = require('../repositories/cart.repository');
const ApiError = require('../utils/ApiError');
const { calculateTotals, lineTotal } = require('../utils/pricing');

const MAX_QTY_PER_LINE = 99;

/**
 * Turn product rows + quantities into a priced cart. Prices always come from the DB.
 * Lines that can't be bought right now are flagged (not silently dropped) so the UI can explain why.
 */
function priceLines(lines) {
  const items = lines.map(({ product, quantity }) => {
    const unitPrice = Number(product.price);
    let issue = null;
    if (!product.isActive) issue = 'UNAVAILABLE';
    else if (product.stockQuantity === 0) issue = 'OUT_OF_STOCK';
    else if (quantity > product.stockQuantity) issue = 'INSUFFICIENT_STOCK';

    return {
      productId: product.id,
      name: product.name,
      sku: product.sku,
      imageUrl: product.images?.[0]?.url ?? null,
      unitPrice,
      quantity,
      lineTotal: lineTotal(unitPrice, quantity),
      stockQuantity: product.stockQuantity,
      issue,
    };
  });
  const purchasable = items.filter((i) => !i.issue);
  return {
    items,
    summary: calculateTotals(purchasable),
    canCheckout: items.length > 0 && purchasable.length === items.length,
  };
}

async function loadProduct(productId, tx = prisma) {
  const product = await tx.product.findUnique({
    where: { id: productId },
    select: { id: true, name: true, stockQuantity: true, isActive: true },
  });
  if (!product || !product.isActive) throw ApiError.notFound('Product not found');
  return product;
}

function assertStock(product, quantity) {
  if (quantity > product.stockQuantity) {
    throw ApiError.insufficientStock([
      { productId: product.id, name: product.name, requested: quantity, available: product.stockQuantity },
    ]);
  }
}

const cartService = {
  priceLines,

  async getCart(userId) {
    const items = await cartRepository.getItems(userId);
    return priceLines(items);
  },

  async addItem(userId, { productId, quantity }) {
    const product = await loadProduct(productId);
    const cart = await cartRepository.getOrCreate(userId);
    const existing = await cartRepository.findItem(cart.id, productId);
    const newQty = Math.min((existing?.quantity ?? 0) + quantity, MAX_QTY_PER_LINE);
    assertStock(product, newQty);
    await cartRepository.upsertItem(cart.id, productId, newQty);
    return this.getCart(userId);
  },

  async updateItem(userId, productId, quantity) {
    const cart = await cartRepository.getOrCreate(userId);
    const existing = await cartRepository.findItem(cart.id, productId);
    if (!existing) throw ApiError.notFound('Item is not in your cart');
    const product = await loadProduct(productId);
    assertStock(product, quantity);
    await cartRepository.upsertItem(cart.id, productId, quantity);
    return this.getCart(userId);
  },

  async removeItem(userId, productId) {
    const cart = await cartRepository.getOrCreate(userId);
    await cartRepository.removeItem(cart.id, productId);
    return this.getCart(userId);
  },

  async clear(userId) {
    await cartRepository.clear(userId);
    return this.getCart(userId);
  },

  /**
   * Merge a guest (localStorage) cart into the user's DB cart after login.
   * Quantities are summed and capped at available stock; unknown/inactive products are skipped.
   */
  async merge(userId, guestItems) {
    const warnings = [];
    const combined = new Map();
    for (const { productId, quantity } of guestItems) {
      combined.set(productId, (combined.get(productId) || 0) + quantity);
    }

    await prisma.$transaction(async (tx) => {
      const cart = await cartRepository.getOrCreate(userId, tx);
      const products = await tx.product.findMany({
        where: { id: { in: [...combined.keys()] } },
        select: { id: true, name: true, stockQuantity: true, isActive: true },
      });
      const byId = new Map(products.map((p) => [p.id, p]));

      for (const [productId, guestQty] of combined) {
        const product = byId.get(productId);
        if (!product || !product.isActive) {
          warnings.push({ productId, message: 'A product in your cart is no longer available' });
          continue;
        }
        const existing = await cartRepository.findItem(cart.id, productId, tx);
        const wanted = Math.min((existing?.quantity ?? 0) + guestQty, MAX_QTY_PER_LINE);
        const finalQty = Math.min(wanted, product.stockQuantity);
        if (finalQty <= 0) {
          warnings.push({ productId, message: `${product.name} is out of stock` });
          continue;
        }
        if (finalQty < wanted) {
          warnings.push({ productId, message: `Only ${finalQty} of ${product.name} available; quantity adjusted` });
        }
        await cartRepository.upsertItem(cart.id, productId, finalQty, tx);
      }
    });

    return { ...(await this.getCart(userId)), warnings };
  },

  /** Price an anonymous cart (guest checkout preview). Nothing is persisted. */
  async quote(guestItems) {
    const ids = [...new Set(guestItems.map((i) => i.productId))];
    const products = await prisma.product.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, name: true, sku: true, price: true, stockQuantity: true, isActive: true,
        images: { select: { url: true }, orderBy: { sortOrder: 'asc' }, take: 1 },
      },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    const lines = guestItems
      .filter((i) => byId.has(i.productId))
      .map((i) => ({ product: byId.get(i.productId), quantity: i.quantity }));
    return priceLines(lines);
  },
};

module.exports = cartService;
