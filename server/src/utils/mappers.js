/** Convert DB rows (Prisma Decimals, nested relations) into plain API DTOs. */

const money = (d) => (d == null ? null : Number(d));

function toProductSummary(p) {
  const images = p.images || [];
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    price: money(p.price),
    stockQuantity: p.stockQuantity,
    inStock: p.stockQuantity > 0,
    isLowStock: p.isLowStock,
    category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : null,
    imageUrl: p.imageUrl ?? images[0]?.url ?? null,
    createdAt: p.createdAt,
  };
}

function toProductDetail(p) {
  return {
    ...toProductSummary(p),
    description: p.description,
    isActive: p.isActive,
    lowStockThreshold: p.lowStockThreshold,
    images: (p.images || []).map((i) => ({ id: i.id, url: i.url, altText: i.altText })),
  };
}

function toCategory(c) {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    productCount: c._count?.products ?? c.productCount ?? undefined,
  };
}

function pageMeta({ page, pageSize, total }) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

module.exports = { money, toProductSummary, toProductDetail, toCategory, pageMeta };
