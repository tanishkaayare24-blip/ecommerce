/* eslint-disable no-console */
/**
 * Seed script: 2 admins, 50 customers, 20 categories, 5,000 products (+images),
 * 2,000 orders with items and status history.
 *
 * Deterministic (faker.seed) so benchmark runs are comparable.
 * Re-runnable: truncates every table first.
 */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { faker } = require('@faker-js/faker');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();
faker.seed(42);

const COUNTS = {
  customers: 50,
  products: 5000,
  orders: 2000,
};

const CATEGORY_NAMES = [
  'Electronics', 'Computers', 'Smartphones', 'Audio', 'Cameras',
  'Home & Kitchen', 'Furniture', 'Garden', 'Tools', 'Automotive',
  'Books', 'Toys & Games', 'Sports', 'Outdoors', 'Fitness',
  'Fashion', 'Shoes', 'Beauty', 'Health', 'Pet Supplies',
];

const TABLES = [
  'audit_logs', 'order_status_history', 'order_items', 'orders',
  'cart_items', 'carts', 'product_images', 'products', 'categories',
  'refresh_tokens', 'users',
];

const STATUS_FLOW = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED'];

function slugify(s) {
  return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function pickStatus() {
  const r = faker.number.float({ min: 0, max: 1 });
  if (r < 0.1) return 'PENDING';
  if (r < 0.25) return 'CONFIRMED';
  if (r < 0.45) return 'SHIPPED';
  if (r < 0.9) return 'DELIVERED';
  return 'CANCELLED';
}

const toCents = (d) => Math.round(Number(d) * 100);
const fromCents = (c) => (c / 100).toFixed(2);

async function truncateAll() {
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of TABLES) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
  }
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
}

async function seedUsers() {
  const adminHash = await bcrypt.hash('Admin123!', 10);
  const customerHash = await bcrypt.hash('Customer123!', 10);

  const users = [
    { email: 'superadmin@shop.dev', name: 'Sam Super', role: 'SUPER_ADMIN', passwordHash: adminHash },
    { email: 'admin@shop.dev', name: 'Alex Admin', role: 'ADMIN', passwordHash: adminHash },
  ];
  for (let i = 1; i <= COUNTS.customers; i++) {
    users.push({
      email: `customer${i}@shop.dev`,
      name: faker.person.fullName(),
      role: 'CUSTOMER',
      passwordHash: customerHash,
      createdAt: faker.date.past({ years: 1 }),
    });
  }
  await prisma.user.createMany({ data: users });
  return prisma.user.findMany({ where: { role: 'CUSTOMER' }, select: { id: true, name: true } });
}

async function seedCategories() {
  await prisma.category.createMany({
    data: CATEGORY_NAMES.map((name) => ({
      name,
      slug: slugify(name),
      description: `Browse our ${name.toLowerCase()} collection.`,
    })),
  });
  return prisma.category.findMany({ select: { id: true, name: true } });
}

async function seedProducts(categories) {
  const products = [];
  for (let i = 1; i <= COUNTS.products; i++) {
    const category = categories[(i - 1) % categories.length];
    const stock = faker.number.int({ min: 0, max: 10 }) < 1
      ? faker.number.int({ min: 0, max: 10 }) // ~10% low stock
      : faker.number.int({ min: 11, max: 300 });
    const name = `${faker.commerce.productAdjective()} ${faker.commerce.productMaterial()} ${faker.commerce.product()}`;
    products.push({
      categoryId: category.id,
      sku: `SKU-${String(i).padStart(6, '0')}`,
      name,
      description: `${faker.commerce.productDescription()} ${faker.lorem.paragraph({ min: 2, max: 5 })}`,
      price: faker.commerce.price({ min: 3, max: 1500, dec: 2 }),
      stockQuantity: stock,
      lowStockThreshold: 10,
      isLowStock: stock <= 10,
      isActive: faker.number.int({ min: 0, max: 49 }) !== 0, // ~2% inactive
      createdAt: faker.date.past({ years: 2 }),
    });
  }
  for (const batch of chunk(products, 1000)) {
    await prisma.product.createMany({ data: batch });
  }

  const created = await prisma.product.findMany({
    select: { id: true, name: true, sku: true, price: true },
    orderBy: { id: 'asc' },
  });

  const images = [];
  for (const p of created) {
    const n = faker.number.int({ min: 1, max: 3 });
    for (let k = 0; k < n; k++) {
      images.push({
        productId: p.id,
        url: `https://picsum.photos/seed/shopstack-${p.id}-${k}/600/600`,
        altText: `${p.name} image ${k + 1}`,
        sortOrder: k,
      });
    }
  }
  for (const batch of chunk(images, 2000)) {
    await prisma.productImage.createMany({ data: batch });
  }
  return created;
}

async function seedOrders(customers, products, adminId) {
  const orders = [];
  const itemsByOrderNumber = new Map();

  for (let i = 1; i <= COUNTS.orders; i++) {
    const customer = faker.helpers.arrayElement(customers);
    const status = pickStatus();
    const createdAt = faker.date.recent({ days: 180 });
    const lineCount = faker.number.int({ min: 1, max: 4 });
    const lines = faker.helpers.arrayElements(products, lineCount).map((p) => {
      const quantity = faker.number.int({ min: 1, max: 3 });
      const unit = toCents(p.price);
      return {
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        unitPrice: fromCents(unit),
        quantity,
        lineTotal: fromCents(unit * quantity),
        _cents: unit * quantity,
      };
    });
    const subtotal = lines.reduce((s, l) => s + l._cents, 0);
    const shipping = subtotal >= 5000 ? 0 : 499;
    const paid = status !== 'PENDING';
    const orderNumber = `ORD-${String(i).padStart(8, '0')}`;

    orders.push({
      orderNumber,
      userId: customer.id,
      status,
      paymentStatus: status === 'PENDING' ? 'UNPAID' : status === 'CANCELLED' ? 'REFUNDED' : 'PAID',
      subtotal: fromCents(subtotal),
      shippingFee: fromCents(shipping),
      tax: '0.00',
      total: fromCents(subtotal + shipping),
      shippingName: customer.name,
      shippingLine1: faker.location.streetAddress(),
      shippingCity: faker.location.city(),
      shippingPostcode: faker.location.zipCode(),
      shippingCountry: 'United States',
      paymentReference: paid ? `MOCK-${faker.string.alphanumeric(12).toUpperCase()}` : null,
      paidAt: paid ? createdAt : null,
      createdAt,
    });
    itemsByOrderNumber.set(orderNumber, { lines, status, createdAt });
  }

  for (const batch of chunk(orders, 500)) {
    await prisma.order.createMany({ data: batch });
  }

  const created = await prisma.order.findMany({ select: { id: true, orderNumber: true } });
  const items = [];
  const history = [];
  for (const o of created) {
    const { lines, status, createdAt } = itemsByOrderNumber.get(o.orderNumber);
    for (const { _cents, ...line } of lines) items.push({ ...line, orderId: o.id });

    // Status history: walk the normal flow up to the final status.
    const t = new Date(createdAt);
    history.push({ orderId: o.id, fromStatus: null, toStatus: 'PENDING', note: 'Order placed', createdAt: new Date(t) });
    if (status === 'CANCELLED') {
      history.push({ orderId: o.id, fromStatus: 'PENDING', toStatus: 'CANCELLED', note: 'Cancelled by customer', createdAt: new Date(t.getTime() + 3600e3) });
    } else {
      const target = STATUS_FLOW.indexOf(status);
      for (let s = 1; s <= target; s++) {
        history.push({
          orderId: o.id,
          fromStatus: STATUS_FLOW[s - 1],
          toStatus: STATUS_FLOW[s],
          changedById: s === 1 ? null : adminId,
          note: s === 1 ? 'Auto-confirmed after payment' : null,
          createdAt: new Date(t.getTime() + s * 86400e3),
        });
      }
    }
  }
  for (const batch of chunk(items, 2000)) await prisma.orderItem.createMany({ data: batch });
  for (const batch of chunk(history, 2000)) await prisma.orderStatusHistory.createMany({ data: batch });
  // Keep products.sales_count (popularity) consistent with the seeded orders.
  await prisma.$executeRawUnsafe(`
    UPDATE products p
    LEFT JOIN (
      SELECT oi.product_id, SUM(oi.quantity) AS sold
      FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE o.status <> 'CANCELLED' AND oi.product_id IS NOT NULL
      GROUP BY oi.product_id
    ) s ON s.product_id = p.id
    SET p.sales_count = COALESCE(s.sold, 0)`);
  return { orders: created.length, items: items.length, history: history.length };
}

async function main() {
  const started = Date.now();
  console.log('Truncating tables...');
  await truncateAll();

  console.log('Seeding users...');
  const customers = await seedUsers();
  const admin = await prisma.user.findUnique({ where: { email: 'admin@shop.dev' } });

  console.log('Seeding categories...');
  const categories = await seedCategories();

  console.log(`Seeding ${COUNTS.products} products + images...`);
  const products = await seedProducts(categories);

  console.log(`Seeding ${COUNTS.orders} orders...`);
  const stats = await seedOrders(customers, products, admin.id);

  console.log(
    `Done in ${((Date.now() - started) / 1000).toFixed(1)}s: ` +
      `${customers.length + 2} users, ${categories.length} categories, ${products.length} products, ` +
      `${stats.orders} orders, ${stats.items} order items, ${stats.history} status rows.`,
  );
  console.log('Logins: superadmin@shop.dev / admin@shop.dev (Admin123!), customer1..50@shop.dev (Customer123!)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
