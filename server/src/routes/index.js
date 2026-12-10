const { Router } = require('express');
const prisma = require('../lib/prisma');
const { ok } = require('../utils/response');

const router = Router();

router.get('/health', async (req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  return ok(res, { status: 'ok', uptime: process.uptime() });
});

module.exports = router;
