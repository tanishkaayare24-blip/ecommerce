const { Prisma } = require('@prisma/client');

/**
 * Stock changes are done with single atomic UPDATE statements so concurrent checkouts
 * can never drive stock negative. `is_low_stock` is recomputed in the same statement
 * (MySQL evaluates single-table SET assignments left to right, so it sees the new quantity).
 * All functions take a transaction client.
 */
const inventoryRepository = {
  /** Lock product rows (in id order, to avoid deadlocks) and return what checkout needs. */
  lockProducts(tx, ids) {
    const sorted = [...ids].sort((a, b) => a - b);
    return tx.$queryRaw`
      SELECT id, name, sku, price, stock_quantity AS stockQuantity, is_active AS isActive,
             is_low_stock AS isLowStock, low_stock_threshold AS lowStockThreshold
      FROM products
      WHERE id IN (${Prisma.join(sorted)})
      ORDER BY id
      FOR UPDATE`;
  },

  /** Returns true if the decrement happened (enough stock), false otherwise. */
  async decrement(tx, productId, quantity) {
    const affected = await tx.$executeRaw`
      UPDATE products
      SET stock_quantity = stock_quantity - ${quantity},
          is_low_stock = (stock_quantity <= low_stock_threshold),
          sales_count = sales_count + ${quantity}
      WHERE id = ${productId} AND is_active = 1 AND stock_quantity >= ${quantity}`;
    return affected === 1;
  },

  /** Restock after a cancellation: returns the units and takes them back out of sales_count. */
  increment(tx, productId, quantity) {
    return tx.$executeRaw`
      UPDATE products
      SET stock_quantity = stock_quantity + ${quantity},
          is_low_stock = (stock_quantity <= low_stock_threshold),
          sales_count = GREATEST(sales_count - ${quantity}, 0)
      WHERE id = ${productId}`;
  },

  findLowStock(tx, ids) {
    if (!ids.length) return [];
    return tx.product.findMany({
      where: { id: { in: ids }, isLowStock: true },
      select: { id: true, sku: true, name: true, stockQuantity: true, lowStockThreshold: true },
    });
  },
};

module.exports = inventoryRepository;
