const { PrismaClient } = require('@prisma/client');

// One PrismaClient per process. Set PRISMA_LOG_QUERIES=1 to print SQL (handy for N+1 hunting).
const prisma = new PrismaClient({
  log: process.env.PRISMA_LOG_QUERIES ? ['query', 'warn', 'error'] : ['warn', 'error'],
});

module.exports = prisma;
