const prisma = require('../lib/prisma');

const categoryRepository = {
  listWithCounts() {
    return prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: { where: { isActive: true } } } } },
    });
  },

  findByIdOrSlug(value) {
    const id = Number(value);
    return prisma.category.findFirst({
      where: Number.isInteger(id) && id > 0 ? { id } : { slug: value },
    });
  },
};

module.exports = categoryRepository;
