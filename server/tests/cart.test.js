const { app, request, prisma, resetDb, createUser, createProduct, auth } = require('./helpers');

let customer;
let mouse;
let keyboard;
let scarce;
let inactive;

beforeAll(async () => {
  await resetDb();
  customer = await createUser();
  mouse = await createProduct({ name: 'Mouse', price: '19.99', stockQuantity: 50 });
  keyboard = await createProduct({ name: 'Keyboard', price: '35.50', stockQuantity: 20 });
  scarce = await createProduct({ name: 'Rare Item', price: '5.00', stockQuantity: 2 });
  inactive = await createProduct({ name: 'Retired', price: '1.00', stockQuantity: 10, isActive: false });
});
afterAll(() => prisma.$disconnect());

const api = () => ({
  get: () => request(app).get('/api/cart').set(auth(customer.token)),
  add: (body) => request(app).post('/api/cart/items').set(auth(customer.token)).send(body),
  update: (id, quantity) => request(app).patch(`/api/cart/items/${id}`).set(auth(customer.token)).send({ quantity }),
  remove: (id) => request(app).delete(`/api/cart/items/${id}`).set(auth(customer.token)),
  clear: () => request(app).delete('/api/cart').set(auth(customer.token)),
});

describe('Cart', () => {
  test('requires authentication', async () => {
    await request(app).get('/api/cart').expect(401);
  });

  test('starts empty', async () => {
    const res = await api().get().expect(200);
    expect(res.body.data).toMatchObject({ items: [], summary: { total: 0 }, canCheckout: false });
  });

  test('adding the same product twice increments quantity; prices are calculated server-side', async () => {
    await api().add({ productId: mouse.id, quantity: 2 }).expect(200);
    const res = await api().add({ productId: mouse.id, quantity: 1 }).expect(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({ productId: mouse.id, quantity: 3, unitPrice: 19.99, lineTotal: 59.97 });
    expect(res.body.data.summary).toMatchObject({ subtotal: 59.97, shippingFee: 0, total: 59.97 });
  });

  test('rejects a client-supplied price instead of trusting it', async () => {
    const res = await api().add({ productId: keyboard.id, quantity: 1, price: 0.01 }).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('cart totals combine lines and apply the shipping rule', async () => {
    await api().update(mouse.id, 1).expect(200);
    const res = await api().add({ productId: keyboard.id, quantity: 1 }).expect(200);
    // 19.99 + 35.50 = 55.49 -> free shipping
    expect(res.body.data.summary).toMatchObject({ itemCount: 2, subtotal: 55.49, shippingFee: 0, total: 55.49 });

    const res2 = await api().remove(keyboard.id).expect(200);
    // 19.99 -> under $50, flat 4.99
    expect(res2.body.data.summary).toMatchObject({ subtotal: 19.99, shippingFee: 4.99, total: 24.98 });
  });

  test('checks stock on add and on update', async () => {
    const res = await api().add({ productId: scarce.id, quantity: 3 }).expect(409);
    expect(res.body.error).toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect(res.body.error.details[0]).toMatchObject({ productId: scarce.id, available: 2 });

    await api().add({ productId: scarce.id, quantity: 2 }).expect(200);
    await api().update(scarce.id, 3).expect(409);
  });

  test('flags lines whose stock dropped after they were added', async () => {
    await prisma.product.update({ where: { id: scarce.id }, data: { stockQuantity: 1 } });
    const res = await api().get().expect(200);
    const line = res.body.data.items.find((i) => i.productId === scarce.id);
    expect(line.issue).toBe('INSUFFICIENT_STOCK');
    expect(res.body.data.canCheckout).toBe(false);
  });

  test('cannot add inactive or missing products', async () => {
    await api().add({ productId: inactive.id, quantity: 1 }).expect(404);
    await api().add({ productId: 999999, quantity: 1 }).expect(404);
  });

  test('updating an item that is not in the cart is 404', async () => {
    await api().update(keyboard.id, 1).expect(404);
  });

  test('clear empties the cart', async () => {
    const res = await api().clear().expect(200);
    expect(res.body.data.items).toEqual([]);
  });
});

describe('Guest cart', () => {
  test('quote prices a guest cart without persisting it', async () => {
    const res = await request(app)
      .post('/api/cart/quote')
      .send({ items: [{ productId: keyboard.id, quantity: 2 }, { productId: 999999, quantity: 1 }] })
      .expect(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.summary).toMatchObject({ subtotal: 71, total: 71 });
  });

  test('merge sums quantities, caps at stock and reports warnings', async () => {
    await prisma.product.update({ where: { id: scarce.id }, data: { stockQuantity: 2 } });
    await api().add({ productId: mouse.id, quantity: 1 }).expect(200);

    const res = await request(app)
      .post('/api/cart/merge')
      .set(auth(customer.token))
      .send({
        items: [
          { productId: mouse.id, quantity: 2 },
          { productId: scarce.id, quantity: 5 },
          { productId: inactive.id, quantity: 1 },
        ],
      })
      .expect(200);

    const qty = Object.fromEntries(res.body.data.items.map((i) => [i.productId, i.quantity]));
    expect(qty).toEqual({ [mouse.id]: 3, [scarce.id]: 2 });
    expect(res.body.data.warnings).toHaveLength(2);
  });
});
