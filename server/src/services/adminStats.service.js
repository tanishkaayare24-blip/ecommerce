const prisma = require('../lib/prisma');
const { money } = require('../utils/mappers');

function startOfTodayUtc() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

const adminStatsService = {
  async overview() {
    const today = startOfTodayUtc();
    const thirtyDaysAgo = new Date(today.getTime() - 29 * 86400e3);

    const [revenueAll, revenue30, ordersToday, pendingOrders, lowStockItems, totalCustomers] = await Promise.all([
      prisma.order.aggregate({ _sum: { total: true }, where: { paymentStatus: 'PAID' } }),
      prisma.order.aggregate({ _sum: { total: true }, where: { paymentStatus: 'PAID', createdAt: { gte: thirtyDaysAgo } } }),
      prisma.order.count({ where: { createdAt: { gte: today } } }),
      prisma.order.count({ where: { status: 'PENDING' } }),
      prisma.product.count({ where: { isLowStock: true, isActive: true } }),
      prisma.user.count({ where: { role: 'CUSTOMER' } }),
    ]);

    return {
      revenue: money(revenueAll._sum.total) ?? 0,
      revenueLast30Days: money(revenue30._sum.total) ?? 0,
      ordersToday,
      pendingOrders,
      lowStockItems,
      totalCustomers,
    };
  },

  /** Daily paid revenue + order count for the last N days (missing days filled with 0). */
  async sales(days) {
    const today = startOfTodayUtc();
    const from = new Date(today.getTime() - (days - 1) * 86400e3);
    const rows = await prisma.$queryRaw`
      SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
             CAST(SUM(total) AS DECIMAL(14,2)) AS revenue,
             COUNT(*) AS orders
      FROM orders
      WHERE created_at >= ${from} AND payment_status = 'PAID'
      GROUP BY day
      ORDER BY day`;
    const byDay = new Map(rows.map((r) => [r.day, r]));
    const series = [];
    for (let i = 0; i < days; i++) {
      const day = new Date(from.getTime() + i * 86400e3).toISOString().slice(0, 10);
      const r = byDay.get(day);
      series.push({ date: day, revenue: r ? Number(r.revenue) : 0, orders: r ? Number(r.orders) : 0 });
    }
    return series;
  },

  async lowStock(limit = 10) {
    const products = await prisma.product.findMany({
      where: { isLowStock: true, isActive: true },
      select: { id: true, sku: true, name: true, stockQuantity: true, lowStockThreshold: true },
      orderBy: [{ stockQuantity: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return products;
  },
};

module.exports = adminStatsService;
