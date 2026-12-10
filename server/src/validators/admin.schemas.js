const { z } = require('zod');
const { ORDER_STATUSES } = require('./order.schemas');

const page = z.coerce.number().int().min(1).default(1);
const pageSize = z.coerce.number().int().min(1).max(100).default(20);
const idParam = z.object({ id: z.coerce.number().int().positive() });
const emptyToUndefined = (v) => (v === '' ? undefined : v);

const money = z.coerce.number().positive().max(99999999).multipleOf(0.01, 'Price can have at most 2 decimals');
const imageUrl = z.string().trim().url('Image URL must be a valid URL').max(500);

const productBody = z
  .object({
    sku: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9_-]+$/, 'SKU may contain letters, numbers, - and _'),
    name: z.string().trim().min(2).max(200),
    description: z.string().trim().min(1).max(10000),
    price: money,
    stockQuantity: z.coerce.number().int().min(0).max(1000000),
    lowStockThreshold: z.coerce.number().int().min(0).max(100000).default(10),
    categoryId: z.coerce.number().int().positive(),
    isActive: z.boolean().default(true),
    imageUrls: z.array(imageUrl).max(8).default([]),
  })
  .strict();

const productUpdateBody = productBody.partial().strict();

const stockBody = z
  .object({
    stockQuantity: z.coerce.number().int().min(0).max(1000000).optional(),
    delta: z.coerce.number().int().min(-1000000).max(1000000).optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((v) => (v.stockQuantity == null) !== (v.delta == null), {
    message: 'Provide exactly one of stockQuantity or delta',
  });

const adminProductQuery = z.object({
  q: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  categoryId: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  status: z.enum(['active', 'inactive', 'all']).default('all'),
  lowStock: z.preprocess(emptyToUndefined, z.enum(['true', 'false']).optional()),
  page,
  pageSize,
});

const isoDate = z.preprocess(emptyToUndefined, z.coerce.date().optional());

const adminOrderQuery = z.object({
  status: z.preprocess(emptyToUndefined, z.enum(ORDER_STATUSES).optional()),
  from: isoDate,
  to: isoDate,
  customer: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  q: z.preprocess(emptyToUndefined, z.string().trim().max(40).optional()), // order number
  page,
  pageSize,
  cursor: z.preprocess(emptyToUndefined, z.string().max(100).optional()),
});

const statusBody = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(255).optional(),
});

const bulkStatusBody = z.object({
  orderIds: z.array(z.coerce.number().int().positive()).min(1).max(200),
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(255).optional(),
});

const userQuery = z.object({
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  role: z.preprocess(emptyToUndefined, z.enum(['CUSTOMER', 'ADMIN', 'SUPER_ADMIN']).optional()),
  page,
  pageSize,
});

const roleBody = z.object({ role: z.enum(['CUSTOMER', 'ADMIN', 'SUPER_ADMIN']) }).strict();

const auditQuery = z.object({
  action: z.preprocess(emptyToUndefined, z.string().max(64).optional()),
  entityType: z.preprocess(emptyToUndefined, z.string().max(64).optional()),
  actorId: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  page,
  pageSize,
});

const salesQuery = z.object({ days: z.coerce.number().int().min(7).max(365).default(30) });

module.exports = {
  idParam,
  productBody,
  productUpdateBody,
  stockBody,
  adminProductQuery,
  adminOrderQuery,
  statusBody,
  bulkStatusBody,
  userQuery,
  roleBody,
  auditQuery,
  salesQuery,
};
