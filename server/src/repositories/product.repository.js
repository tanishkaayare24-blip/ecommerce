const { Prisma } = require('@prisma/client');
const prisma = require('../lib/prisma');

/**
 * Product data access (optimized in Phase 7; the baseline is described in bench/REPORT.md).
 *
 *  - Keyword search uses the FULLTEXT index (MATCH ... AGAINST in boolean mode) instead of
 *    LIKE '%q%' over name + description.
 *  - Only the columns the list needs are selected (no TEXT description).
 *  - Sorting uses composite indexes; popularity uses the denormalized sales_count column.
 *  - The first image for all rows on the page is fetched with one IN (...) query.
 */

// InnoDB's default innodb_ft_min_token_size is 3: shorter words are not indexed.
const FT_MIN_TOKEN = 3;

/** "Steel  chair!" -> "+steel* +chair*" (every word required, prefix match). */
function toBooleanQuery(q) {
  const tokens = q
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter((t) => t.length >= FT_MIN_TOKEN)
    .slice(0, 8);
  return tokens.length ? tokens.map((t) => `+${t}*`).join(' ') : null;
}

const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const ORDER_SQL = {
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.price ASC, p.id ASC',
  price_desc: 'p.price DESC, p.id DESC',
  popularity: 'p.sales_count DESC, p.id DESC',
};

function buildWhere({ q, categoryId, minPrice, maxPrice }) {
  const conds = [Prisma.sql`p.is_active = 1`];
  if (categoryId) conds.push(Prisma.sql`p.category_id = ${categoryId}`);
  if (minPrice != null) conds.push(Prisma.sql`p.price >= ${minPrice}`);
  if (maxPrice != null) conds.push(Prisma.sql`p.price <= ${maxPrice}`);
  if (q) {
    const booleanQuery = toBooleanQuery(q);
    conds.push(
      booleanQuery
        ? Prisma.sql`MATCH(p.name, p.description) AGAINST (${booleanQuery} IN BOOLEAN MODE)`
        : Prisma.sql`p.name LIKE ${`%${escapeLike(q)}%`}`, // only words < 3 chars: fall back to name LIKE
    );
  }
  return Prisma.join(conds, ' AND ');
}

async function firstImages(productIds) {
  if (!productIds.length) return new Map();
  const rows = await prisma.$queryRaw`
    SELECT product_id AS productId, url
    FROM product_images
    WHERE product_id IN (${Prisma.join(productIds)})
    ORDER BY product_id, sort_order, id`;
  const map = new Map();
  for (const r of rows) if (!map.has(r.productId)) map.set(r.productId, r.url);
  return map;
}

const summarySelect = {
  id: true, sku: true, name: true, price: true, stockQuantity: true, isLowStock: true, createdAt: true,
  category: { select: { id: true, name: true, slug: true } },
  images: { select: { url: true }, orderBy: { sortOrder: 'asc' }, take: 1 },
};

const productRepository = {
  toBooleanQuery,

  async search({ q, categoryId, minPrice, maxPrice, sort, page, pageSize }) {
    const where = buildWhere({ q, categoryId, minPrice, maxPrice });
    const offset = (page - 1) * pageSize;

    const [rows, countRows] = await Promise.all([
      prisma.$queryRaw`
        SELECT p.id, p.sku, p.name, p.price, p.stock_quantity AS stockQuantity,
               p.is_low_stock AS isLowStock, p.created_at AS createdAt,
               c.id AS categoryId, c.name AS categoryName, c.slug AS categorySlug
        FROM products p
        JOIN categories c ON c.id = p.category_id
        WHERE ${where}
        ORDER BY ${Prisma.raw(ORDER_SQL[sort])}
        LIMIT ${pageSize} OFFSET ${offset}`,
      prisma.$queryRaw`SELECT COUNT(*) AS total FROM products p WHERE ${where}`,
    ]);

    const images = await firstImages(rows.map((r) => r.id));
    const items = rows.map((r) => ({
      id: r.id,
      sku: r.sku,
      name: r.name,
      price: r.price,
      stockQuantity: r.stockQuantity,
      isLowStock: Boolean(r.isLowStock),
      createdAt: r.createdAt,
      category: { id: r.categoryId, name: r.categoryName, slug: r.categorySlug },
      imageUrl: images.get(r.id) ?? null,
    }));
    return { items, total: Number(countRows[0].total) };
  },

  findById(id) {
    return prisma.product.findUnique({
      where: { id },
      select: {
        id: true, sku: true, name: true, description: true, price: true, stockQuantity: true,
        lowStockThreshold: true, isLowStock: true, isActive: true, categoryId: true, createdAt: true,
        category: { select: { id: true, name: true, slug: true } },
        images: { select: { id: true, url: true, altText: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
  },

  findRelated(categoryId, excludeId, take = 4) {
    return prisma.product.findMany({
      where: { categoryId, isActive: true, id: { not: excludeId } },
      select: summarySelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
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
