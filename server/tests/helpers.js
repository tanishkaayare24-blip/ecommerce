const bcrypt = require('bcryptjs');
const request = require('supertest');
const prisma = require('../src/lib/prisma');
const { createApp } = require('../src/app');
const { signAccessToken } = require('../src/utils/tokens');
const { cache } = require('../src/lib/cache');

const app = createApp();

const TABLES = [
  'audit_logs', 'order_status_history', 'order_items', 'orders', 'cart_items', 'carts',
  'product_images', 'products', 'categories', 'refresh_tokens', 'users',
];

async function resetDb() {
  cache.clear();
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
  for (const t of TABLES) await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\``);
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
}

let userSeq = 0;
async function createUser({ role = 'CUSTOMER', password = 'Password123', email } = {}) {
  userSeq += 1;
  const user = await prisma.user.create({
    data: {
      email: email || `user${userSeq}-${Date.now()}@test.dev`,
      name: `Test User ${userSeq}`,
      role,
      passwordHash: await bcrypt.hash(password, 4),
    },
  });
  return { user, token: signAccessToken(user), password };
}

async function createCategory(overrides = {}) {
  userSeq += 1;
  return prisma.category.create({
    data: { name: `Category ${userSeq}`, slug: `category-${userSeq}-${Date.now()}`, ...overrides },
  });
}

async function createProduct(overrides = {}) {
  userSeq += 1;
  const categoryId = overrides.categoryId || (await createCategory()).id;
  return prisma.product.create({
    data: {
      sku: `TEST-${userSeq}-${Date.now()}`,
      name: `Test Product ${userSeq}`,
      description: 'A product used in tests',
      price: '10.00',
      stockQuantity: 10,
      ...overrides,
      categoryId,
    },
  });
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { app, request, prisma, resetDb, createUser, createCategory, createProduct, auth };
