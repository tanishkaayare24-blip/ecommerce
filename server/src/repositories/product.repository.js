const prisma = require('../lib/prisma');

/**
 * Product data access.
 *
 * BASELINE (Phase 3) implementation on purpose: LIKE '%q%' search, OFFSET pagination,
 * full rows with every image, ORDER BY relation count for popularity, and no extra
 * indexes. Phase 7 benchmarks this, then replaces it with an optimized version.
 */
function buildWhere({ q, categoryId, minPrice, maxPrice }) {
  return {
    isActive: true,
    ...(categoryId ? { categoryId } : {}),
    ...(minPrice != null || maxPrice != null
      ? { price: { ...(minPrice != null ? { gte: minPrice } : {}), ...(maxPrice != null ? { lte: maxPrice } : {}) } }
      : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { description: { contains: q } }] } : {}),
  };
}

const ORDER_BY = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  price_asc: [{ price: 'asc' }, { id: 'asc' }],
  price_desc: [{ price: 'desc' }, { id: 'desc' }],
  popularity: [{ orderItems: { _count: 'desc' } }, { id: 'desc' }],
};

const productRepository = {
  async search({ q, categoryId, minPrice, maxPrice, sort, page, pageSize }) {
    const where = buildWhere({ q, categoryId, minPrice, maxPrice });
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { category: true, images: { orderBy: { sortOrder: 'asc' } } },
        orderBy: ORDER_BY[sort],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ]);
    return { items, total };
  },

  findById(id) {
    return prisma.product.findUnique({
      where: { id },
      include: { category: true, images: { orderBy: { sortOrder: 'asc' } } },
    });
  },

  findRelated(categoryId, excludeId, take = 4) {
    return prisma.product.findMany({
      where: { categoryId, isActive: true, id: { not: excludeId } },
      include: { category: true, images: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
      take,
    });
  },

  findManyByIds(ids) {
    return prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, sku: true, price: true, stockQuantity: true, isActive: true },
    });
  },
};

module.exports = productRepository;
