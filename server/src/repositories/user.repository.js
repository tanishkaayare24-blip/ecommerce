const prisma = require('../lib/prisma');

// Never leak password hashes outside the auth service.
const publicUserSelect = { id: true, email: true, name: true, role: true, createdAt: true };

const userRepository = {
  publicUserSelect,

  findByEmailWithPassword(email) {
    return prisma.user.findUnique({ where: { email } });
  },

  findById(id) {
    return prisma.user.findUnique({ where: { id }, select: publicUserSelect });
  },

  create({ email, name, passwordHash, role = 'CUSTOMER' }) {
    return prisma.user.create({ data: { email, name, passwordHash, role }, select: publicUserSelect });
  },

  async list({ search, role, page, pageSize }) {
    const where = {
      ...(role ? { role } : {}),
      ...(search ? { OR: [{ email: { contains: search } }, { name: { contains: search } }] } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: { ...publicUserSelect, _count: { select: { orders: true } } },
        orderBy: { id: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.user.count({ where }),
    ]);
    return { items, total };
  },

  updateRole(id, role) {
    return prisma.user.update({ where: { id }, data: { role }, select: publicUserSelect });
  },
};

module.exports = userRepository;
