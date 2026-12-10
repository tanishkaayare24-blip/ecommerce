const { Router } = require('express');
const prisma = require('../lib/prisma');
const { ok } = require('../utils/response');
const authRoutes = require('./auth.routes');

const router = Router();

router.get('/health', async (req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  return ok(res, { status: 'ok', uptime: process.uptime() });
});

router.use('/auth', authRoutes);

module.exports = router;
