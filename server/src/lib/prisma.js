const { PrismaClient } = require('@prisma/client');

// One PrismaClient per process. Set PRISMA_LOG_QUERIES=1 to print SQL (handy for N+1 hunting).
const prisma = new PrismaClient({
  // Errors are handled by the central error handler; Prisma's own error logging is noise in tests.
  log: process.env.PRISMA_LOG_QUERIES
    ? ['query', 'warn', 'error']
    : process.env.NODE_ENV === 'test'
      ? ['warn']
      : ['warn', 'error'],
});

module.exports = prisma;
