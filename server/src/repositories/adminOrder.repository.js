const prisma = require('../lib/prisma');

/**
 * Admin order list (optimized in Phase 7; baseline described in bench/REPORT.md).
 *
 *  1. Page of ids only: index-only scan on (status, created_at) / (created_at) - no row
 *     data is read for rows that are skipped.
 *  2. Details for just those ids, with customer + items fetched by Prisma in two batched
 *     IN (...) queries. Total queries per request: 5, independent of page size (was 2 + 2N).
 *  3. Keyset pagination via `cursor` (createdAt + id of the last row), so deep pages
 *     cost the same as page 1. Page numbers still work for random access.
 */
function buildWhere({ status, from, to, customer, q }) {
  return {
    ...(status ? { status } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: endOfDay(to) } : {}) } } : {}),
    ...(customer ? { user: { OR: [{ email: { contains: customer } }, { name: { contains: customer } }] } } : {}),
    ...(q ? { orderNumber: { contains: q } } : {}),
  };
}

function endOfDay(d) {
  const e = new Date(d);
  e.setUTCHours(23, 59, 59, 999);
  return e;
}

function encodeCursor(row) {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`).toString('base64url');
}

function decodeCursor(cursor) {
  try {
    const [iso, id] = Buffer.from(cursor, 'base64url').toString().split('|');
    const createdAt = new Date(iso);
    const n = Number(id);
    if (Number.isNaN(createdAt.getTime()) || !Number.isInteger(n)) return null;
    return { createdAt, id: n };
  } catch {
    return null;
  }
}

const listSelect = {
  id: true,
  orderNumber: true,
  status: true,
  paymentStatus: true,
  total: true,
  createdAt: true,
  user: { select: { id: true, name: true, email: true } },
  items: { select: { productName: true, quantity: true }, orderBy: { id: 'asc' } },
};

const adminOrderRepository = {
  buildWhere,
  encodeCursor,
  decodeCursor,

  async list(params) {
    const where = buildWhere(params);
    const keyset = params.cursor ? decodeCursor(params.cursor) : null;
    const pageWhere = keyset
      ? {
          AND: [
            where,
            { OR: [{ createdAt: { lt: keyset.createdAt } }, { createdAt: keyset.createdAt, id: { lt: keyset.id } }] },
          ],
        }
      : where;

    const [page, total] = await Promise.all([
      prisma.order.findMany({
        where: pageWhere,
        select: { id: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: params.pageSize,
        ...(keyset ? {} : { skip: (params.page - 1) * params.pageSize }),
      }),
      prisma.order.count({ where }),
    ]);

    const rows = page.length
      ? await prisma.order.findMany({ where: { id: { in: page.map((p) => p.id) } }, select: listSelect })
      : [];
    const byId = new Map(rows.map((r) => [r.id, r]));
    const items = page.map((p) => byId.get(p.id));
    const last = page[page.length - 1];

    return {
      items,
      total,
      nextCursor: page.length === params.pageSize ? encodeCursor(last) : null,
    };
  },
};

module.exports = adminOrderRepository;
