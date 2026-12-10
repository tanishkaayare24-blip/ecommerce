const { parse } = require('csv-parse/sync');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const auditService = require('./audit.service');
const { toProductDetail, pageMeta } = require('../utils/mappers');
const { invalidateProducts } = require('../lib/cache');

const detailInclude = { category: true, images: { orderBy: { sortOrder: 'asc' } } };

// Prisma Decimals -> plain numbers so audit JSON is readable.
const plain = (v) => (v != null && typeof v === 'object' && typeof v.toNumber === 'function' ? v.toNumber() : v);

function diff(before, after, fields) {
  const changes = {};
  for (const f of fields) {
    const a = plain(before[f]);
    const b = plain(after[f]);
    if (String(a ?? '') !== String(b ?? '')) changes[f] = { from: a, to: b };
  }
  return changes;
}

const TRACKED = ['sku', 'name', 'price', 'stockQuantity', 'lowStockThreshold', 'categoryId', 'isActive', 'description'];

async function assertCategory(categoryId, tx = prisma) {
  const category = await tx.category.findUnique({ where: { id: categoryId } });
  if (!category) throw ApiError.badRequest('Category does not exist', [{ path: 'categoryId', message: 'Unknown category' }]);
}

function imagesCreate(urls, name) {
  return urls.map((url, i) => ({ url, altText: `${name} image ${i + 1}`, sortOrder: i }));
}

// CSV row schema: header names are snake_case to match common spreadsheet exports.
const csvRow = z.object({
  sku: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(10000).default(''),
  price: z.coerce.number().positive().multipleOf(0.01),
  stock_quantity: z.coerce.number().int().min(0),
  category: z.string().trim().min(1), // slug or name
  image_url: z.union([z.string().trim().url(), z.literal('')]).optional(),
  is_active: z
    .enum(['true', 'false', '1', '0', 'yes', 'no', ''])
    .optional()
    .transform((v) => !(v === 'false' || v === '0' || v === 'no')),
  low_stock_threshold: z.union([z.coerce.number().int().min(0), z.literal('')]).optional(),
});

const MAX_IMPORT_ROWS = 5000;

const adminProductService = {
  async list({ q, categoryId, status, lowStock, page, pageSize }) {
    const where = {
      ...(q ? { OR: [{ name: { contains: q } }, { sku: { contains: q } }] } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(status === 'active' ? { isActive: true } : status === 'inactive' ? { isActive: false } : {}),
      ...(lowStock === 'true' ? { isLowStock: true } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        select: {
          id: true, sku: true, name: true, price: true, stockQuantity: true, lowStockThreshold: true,
          isLowStock: true, isActive: true, createdAt: true, updatedAt: true,
          category: { select: { id: true, name: true, slug: true } },
          images: { select: { url: true }, orderBy: { sortOrder: 'asc' }, take: 1 },
        },
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ]);
    return {
      items: items.map((p) => ({ ...toProductDetail(p), description: undefined, images: undefined })),
      meta: pageMeta({ page, pageSize, total }),
    };
  },

  async get(id) {
    const p = await prisma.product.findUnique({ where: { id }, include: detailInclude });
    if (!p) throw ApiError.notFound('Product not found');
    return toProductDetail(p);
  },

  async create(data, actor) {
    await assertCategory(data.categoryId);
    const { imageUrls, ...fields } = data;
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          ...fields,
          isLowStock: fields.stockQuantity <= fields.lowStockThreshold,
          images: { create: imagesCreate(imageUrls, fields.name) },
        },
        include: detailInclude,
      });
      await auditService.record(
        { actorId: actor.id, action: 'PRODUCT_CREATED', entityType: 'Product', entityId: created.id, changes: { sku: created.sku, name: created.name, price: fields.price, stockQuantity: fields.stockQuantity }, ip: actor.ip },
        tx,
      );
      return created;
    });
    invalidateProducts([product.id]);
    return toProductDetail(product);
  },

  async update(id, data, actor) {
    const before = await prisma.product.findUnique({ where: { id } });
    if (!before) throw ApiError.notFound('Product not found');
    if (data.categoryId) await assertCategory(data.categoryId);

    const { imageUrls, ...fields } = data;
    const stock = fields.stockQuantity ?? before.stockQuantity;
    const threshold = fields.lowStockThreshold ?? before.lowStockThreshold;

    const product = await prisma.$transaction(async (tx) => {
      if (imageUrls) {
        await tx.productImage.deleteMany({ where: { productId: id } });
        await tx.productImage.createMany({
          data: imagesCreate(imageUrls, fields.name || before.name).map((img) => ({ ...img, productId: id })),
        });
      }
      const updated = await tx.product.update({
        where: { id },
        data: { ...fields, isLowStock: stock <= threshold },
        include: detailInclude,
      });
      const changes = diff(before, updated, TRACKED);
      if (imageUrls) changes.images = { to: imageUrls };
      if (Object.keys(changes).length) {
        await auditService.record({ actorId: actor.id, action: 'PRODUCT_UPDATED', entityType: 'Product', entityId: id, changes, ip: actor.ip }, tx);
      }
      return updated;
    });
    invalidateProducts([id]);
    return toProductDetail(product);
  },

  async adjustStock(id, { stockQuantity, delta, reason }, actor) {
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.product.findUnique({ where: { id } });
      if (!before) throw ApiError.notFound('Product not found');
      const next = stockQuantity ?? before.stockQuantity + delta;
      if (next < 0) throw ApiError.badRequest('Stock cannot go below zero');

      const updated = await tx.product.update({
        where: { id },
        data: { stockQuantity: next, isLowStock: next <= before.lowStockThreshold },
        include: detailInclude,
      });
      await auditService.record(
        { actorId: actor.id, action: 'STOCK_ADJUSTED', entityType: 'Product', entityId: id, changes: { stockQuantity: { from: before.stockQuantity, to: next }, ...(reason ? { reason } : {}) }, ip: actor.ip },
        tx,
      );
      return toProductDetail(updated);
    });
    invalidateProducts([id]);
    return result;
  },

  /** Soft delete: products referenced by past orders keep their history. */
  async deactivate(id, actor) {
    const before = await prisma.product.findUnique({ where: { id } });
    if (!before) throw ApiError.notFound('Product not found');
    await prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data: { isActive: false } });
      await tx.cartItem.deleteMany({ where: { productId: id } });
      await auditService.record({ actorId: actor.id, action: 'PRODUCT_DEACTIVATED', entityType: 'Product', entityId: id, changes: { sku: before.sku }, ip: actor.ip }, tx);
    });
    invalidateProducts([id]);
    return { id, isActive: false };
  },

  /**
   * CSV bulk import, upsert by SKU. Invalid rows are reported with their line number and
   * skipped; all valid rows are written in one transaction.
   * Columns: sku,name,description,price,stock_quantity,category,image_url,is_active,low_stock_threshold
   */
  async importCsv(buffer, actor) {
    let records;
    try {
      records = parse(buffer, { columns: (h) => h.map((c) => c.trim().toLowerCase()), skip_empty_lines: true, trim: true, bom: true });
    } catch (err) {
      throw ApiError.badRequest(`Could not parse CSV: ${err.message}`);
    }
    if (!records.length) throw ApiError.badRequest('CSV has no data rows');
    if (records.length > MAX_IMPORT_ROWS) throw ApiError.badRequest(`CSV has more than ${MAX_IMPORT_ROWS} rows`);

    const categories = await prisma.category.findMany({ select: { id: true, slug: true, name: true } });
    const catLookup = new Map();
    for (const c of categories) {
      catLookup.set(c.slug.toLowerCase(), c.id);
      catLookup.set(c.name.toLowerCase(), c.id);
    }

    const errors = [];
    const valid = [];
    const seenSkus = new Set();
    records.forEach((raw, idx) => {
      const line = idx + 2; // header is line 1
      const parsed = csvRow.safeParse(raw);
      if (!parsed.success) {
        errors.push({ line, sku: raw.sku, message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
        return;
      }
      const row = parsed.data;
      const categoryId = catLookup.get(row.category.toLowerCase());
      if (!categoryId) {
        errors.push({ line, sku: row.sku, message: `Unknown category "${row.category}"` });
        return;
      }
      if (seenSkus.has(row.sku)) {
        errors.push({ line, sku: row.sku, message: 'Duplicate SKU in file' });
        return;
      }
      seenSkus.add(row.sku);
      valid.push({ ...row, categoryId });
    });

    const existing = await prisma.product.findMany({
      where: { sku: { in: valid.map((r) => r.sku) } },
      select: { id: true, sku: true, lowStockThreshold: true },
    });
    const bySku = new Map(existing.map((p) => [p.sku, p]));
    let created = 0;
    let updated = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of valid) {
        const current = bySku.get(row.sku);
        const threshold = row.low_stock_threshold === '' || row.low_stock_threshold == null
          ? current?.lowStockThreshold ?? 10
          : row.low_stock_threshold;
        const fields = {
          name: row.name,
          description: row.description || row.name,
          price: row.price,
          stockQuantity: row.stock_quantity,
          lowStockThreshold: threshold,
          isLowStock: row.stock_quantity <= threshold,
          isActive: row.is_active,
          categoryId: row.categoryId,
        };
        if (current) {
          await tx.product.update({ where: { id: current.id }, data: fields });
          if (row.image_url) {
            await tx.productImage.deleteMany({ where: { productId: current.id } });
            await tx.productImage.create({ data: { productId: current.id, url: row.image_url, altText: row.name, sortOrder: 0 } });
          }
          updated += 1;
        } else {
          await tx.product.create({
            data: { ...fields, sku: row.sku, ...(row.image_url ? { images: { create: [{ url: row.image_url, altText: row.name, sortOrder: 0 }] } } : {}) },
          });
          created += 1;
        }
      }
      await auditService.record(
        { actorId: actor.id, action: 'PRODUCTS_IMPORTED', entityType: 'Product', entityId: null, changes: { rows: records.length, created, updated, rejected: errors.length }, ip: actor.ip },
        tx,
      );
    }, { timeout: 120000, maxWait: 10000 });

    invalidateProducts();
    return { totalRows: records.length, created, updated, rejected: errors.length, errors: errors.slice(0, 100) };
  },
};

module.exports = adminProductService;
