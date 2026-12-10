const { z } = require('zod');

const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

const checkoutSchema = z.object({
  shipping: z.object({
    name: z.string().trim().min(2).max(120),
    line1: z.string().trim().min(3).max(200),
    city: z.string().trim().min(2).max(100),
    postcode: z.string().trim().min(2).max(20),
    country: z.string().trim().min(2).max(60),
  }),
});

// Mock card form. Card data is validated and immediately discarded; nothing is stored.
const paySchema = z.object({
  cardNumber: z
    .string()
    .transform((s) => s.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^\d{12,19}$/, 'Card number must be 12-19 digits')),
  expiry: z.string().regex(/^(0[1-9]|1[0-2])\/\d{2}$/, 'Use MM/YY'),
  cvc: z.string().regex(/^\d{3,4}$/, 'CVC must be 3 or 4 digits'),
  nameOnCard: z.string().trim().min(2).max(120),
});

const idParam = z.object({ id: z.coerce.number().int().positive() });

const myOrdersQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

module.exports = { checkoutSchema, paySchema, idParam, myOrdersQuery, ORDER_STATUSES };
