// Runs in every test worker before any module is loaded: point Prisma at the test DB.
require('dotenv').config();

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'mysql://shop:shop_password@localhost:3306/ecommerce_test';
process.env.LOGIN_RATE_LIMIT_MAX = process.env.LOGIN_RATE_LIMIT_MAX || '5';
