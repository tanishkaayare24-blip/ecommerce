const { Router } = require('express');
const prisma = require('../lib/prisma');
const { ok } = require('../utils/response');
const authRoutes = require('./auth.routes');
const { productRouter, categoryRouter } = require('./product.routes');
const cartRoutes = require('./cart.routes');
const orderRoutes = require('./order.routes');
const adminRoutes = require('./admin.routes');

const router = Router();

router.get('/health', async (req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  return ok(res, { status: 'ok', uptime: process.uptime() });
});

router.use('/auth', authRoutes);
router.use('/products', productRouter);
router.use('/categories', categoryRouter);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
