const { z } = require('zod');

const SORTS = ['newest', 'price_asc', 'price_desc', 'popularity'];

const productListQuery = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: z.string().trim().max(120).optional(), // id or slug
    minPrice: z.coerce.number().nonnegative().optional(),
    maxPrice: z.coerce.number().nonnegative().optional(),
    sort: z.enum(SORTS).default('newest'),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    pageSize: z.coerce.number().int().min(1).max(48).default(24),
  })
  .refine((v) => v.minPrice == null || v.maxPrice == null || v.minPrice <= v.maxPrice, {
    message: 'minPrice must be less than or equal to maxPrice',
    path: ['minPrice'],
  });

const idParam = z.object({ id: z.coerce.number().int().positive() });

module.exports = { productListQuery, idParam, SORTS };
