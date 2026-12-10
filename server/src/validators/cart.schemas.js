const { z } = require('zod');

const productId = z.coerce.number().int().positive();
const quantity = z.coerce.number().int().min(1).max(99);

// .strict() rejects unknown keys, so a client can't even *try* to send a price.
const addItemSchema = z.object({ productId, quantity: quantity.default(1) }).strict();
const updateItemSchema = z.object({ quantity }).strict();
const productIdParam = z.object({ productId });

const guestItemsSchema = z
  .object({
    items: z.array(z.object({ productId, quantity })).max(100),
  })
  .strict();

module.exports = { addItemSchema, updateItemSchema, productIdParam, guestItemsSchema };
