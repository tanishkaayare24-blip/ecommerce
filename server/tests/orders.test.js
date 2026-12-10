const { app, request, prisma, resetDb, createUser, createProduct, auth } = require('./helpers');
const orderRepository = require('../src/repositories/order.repository');
const notificationService = require('../src/services/notification.service');

const SHIPPING = { name: 'Jane Doe', line1: '1 Main St', city: 'Springfield', postcode: '12345', country: 'USA' };
const CARD = { cardNumber: '4242 4242 4242 4242', expiry: '12/30', cvc: '123', nameOnCard: 'Jane Doe' };

const stockOf = async (id) => (await prisma.product.findUnique({ where: { id } })).stockQuantity;
const addToCart = (token, productId, quantity) =>
  request(app).post('/api/cart/items').set(auth(token)).send({ productId, quantity }).expect(200);
const checkout = (token) => request(app).post('/api/orders/checkout').set(auth(token)).send({ shipping: SHIPPING });

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('Checkout transaction', () => {
  test('creates the order, snapshots prices, decrements stock and clears the cart', async () => {
    const { token, user } = await createUser();
    const a = await createProduct({ price: '20.00', stockQuantity: 10 });
    const b = await createProduct({ price: '7.25', stockQuantity: 5 });
    await addToCart(token, a.id, 2);
    await addToCart(token, b.id, 1);

    const res = await checkout(token).expect(201);
    const order = res.body.data;
    expect(order).toMatchObject({ status: 'PENDING', paymentStatus: 'UNPAID', subtotal: 47.25, shippingFee: 4.99, total: 52.24 });
    expect(order.items.map((i) => [i.productId, i.quantity, i.unitPrice])).toEqual([[a.id, 2, 20], [b.id, 1, 7.25]]);
    expect(order.statusHistory).toEqual([expect.objectContaining({ fromStatus: null, toStatus: 'PENDING' })]);

    expect(await stockOf(a.id)).toBe(8);
    expect(await stockOf(b.id)).toBe(4);
    expect(await prisma.cartItem.count()).toBe(0);

    // Snapshot: later price changes don't touch the order
    await prisma.product.update({ where: { id: a.id }, data: { price: '999.00' } });
    const mine = await request(app).get(`/api/orders/${order.id}`).set(auth(token)).expect(200);
    expect(mine.body.data.items[0].unitPrice).toBe(20);
    expect(user.id).toBeTruthy();
  });

  test('rolls back everything when one item runs out of stock', async () => {
    const { token } = await createUser();
    const plenty = await createProduct({ stockQuantity: 10 });
    const scarce = await createProduct({ stockQuantity: 3 });
    await addToCart(token, plenty.id, 2);
    await addToCart(token, scarce.id, 3);
    // Someone else buys the scarce item after it was added to this cart
    await prisma.product.update({ where: { id: scarce.id }, data: { stockQuantity: 1 } });

    const res = await checkout(token).expect(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(res.body.error.details).toEqual([expect.objectContaining({ productId: scarce.id, requested: 3, available: 1 })]);

    expect(await stockOf(plenty.id)).toBe(10);
    expect(await stockOf(scarce.id)).toBe(1);
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.cartItem.count()).toBe(2);
  });

  test('rolls back stock decrements if a later step fails', async () => {
    const { token } = await createUser();
    const p = await createProduct({ stockQuantity: 5 });
    await addToCart(token, p.id, 2);

    const spy = jest.spyOn(orderRepository, 'createWithItems').mockRejectedValueOnce(new Error('DB exploded'));
    await checkout(token).expect(500);
    spy.mockRestore();

    expect(await stockOf(p.id)).toBe(5); // decrement was rolled back
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.cartItem.count()).toBe(1);
  });

  test('two customers racing for the last unit: exactly one wins, stock never goes negative', async () => {
    const p = await createProduct({ stockQuantity: 1 });
    const u1 = await createUser();
    const u2 = await createUser();
    await addToCart(u1.token, p.id, 1);
    await addToCart(u2.token, p.id, 1);

    const results = await Promise.all([checkout(u1.token), checkout(u2.token)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(p.id)).toBe(0);
    expect(await prisma.order.count()).toBe(1);
  });

  test('empty cart cannot be checked out', async () => {
    const { token } = await createUser();
    const res = await checkout(token).expect(400);
    expect(res.body.error.message).toMatch(/empty/i);
  });

  test('shipping address is validated', async () => {
    const { token } = await createUser();
    await request(app).post('/api/orders/checkout').set(auth(token)).send({ shipping: { name: 'x' } }).expect(422);
  });
});

describe('Automations', () => {
  test('successful payment auto-confirms the order and sends the confirmation email', async () => {
    const { token, user } = await createUser();
    const p = await createProduct({ price: '60.00' });
    await addToCart(token, p.id, 1);
    const order = (await checkout(token)).body.data;

    const outboxBefore = notificationService.outbox.length;
    const res = await request(app).post(`/api/orders/${order.id}/pay`).set(auth(token)).send(CARD).expect(200);
    expect(res.body.data).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID' });
    expect(res.body.data.statusHistory.map((h) => h.toStatus)).toEqual(['PENDING', 'CONFIRMED']);
    expect(res.body.data.statusHistory[1]).toMatchObject({ changedBy: null, note: 'Auto-confirmed after successful payment' });

    const email = notificationService.outbox.slice(outboxBefore).find((m) => m.to === user.email);
    expect(email.subject).toMatch(/confirmed/);

    await request(app).post(`/api/orders/${order.id}/pay`).set(auth(token)).send(CARD).expect(409);
  });

  test('declined mock card leaves the order pending with FAILED payment', async () => {
    const { token } = await createUser();
    const p = await createProduct();
    await addToCart(token, p.id, 1);
    const order = (await checkout(token)).body.data;

    const res = await request(app)
      .post(`/api/orders/${order.id}/pay`)
      .set(auth(token))
      .send({ ...CARD, cardNumber: '4000000000000002' })
      .expect(402);
    expect(res.body.error.code).toBe('PAYMENT_DECLINED');
    const fresh = await prisma.order.findUnique({ where: { id: order.id } });
    expect(fresh).toMatchObject({ status: 'PENDING', paymentStatus: 'FAILED' });

    // Retry with a good card works
    await request(app).post(`/api/orders/${order.id}/pay`).set(auth(token)).send(CARD).expect(200);
  });

  test('cancelling a pending order restocks items automatically and logs history + audit', async () => {
    const { token, user } = await createUser();
    const p = await createProduct({ stockQuantity: 10 });
    await addToCart(token, p.id, 4);
    const order = (await checkout(token)).body.data;
    expect(await stockOf(p.id)).toBe(6);

    const res = await request(app).post(`/api/orders/${order.id}/cancel`).set(auth(token)).expect(200);
    expect(res.body.data.status).toBe('CANCELLED');
    expect(await stockOf(p.id)).toBe(10);

    const audit = await prisma.auditLog.findFirst({ where: { action: 'ORDER_STATUS_CHANGED', entityId: String(order.id) } });
    expect(audit).toMatchObject({ actorId: user.id, changes: { from: 'PENDING', to: 'CANCELLED', note: 'Cancelled by customer' } });

    // Cancelling twice is rejected and does not restock twice
    await request(app).post(`/api/orders/${order.id}/cancel`).set(auth(token)).expect(409);
    expect(await stockOf(p.id)).toBe(10);
  });

  test('customers cannot cancel once the order is confirmed', async () => {
    const { token } = await createUser();
    const p = await createProduct();
    await addToCart(token, p.id, 1);
    const order = (await checkout(token)).body.data;
    await request(app).post(`/api/orders/${order.id}/pay`).set(auth(token)).send(CARD).expect(200);
    const res = await request(app).post(`/api/orders/${order.id}/cancel`).set(auth(token)).expect(409);
    expect(res.body.error.message).toMatch(/only pending/i);
  });

  test('stock dropping to the threshold flags the product as low stock and alerts inventory', async () => {
    const { token } = await createUser();
    const p = await createProduct({ stockQuantity: 12, lowStockThreshold: 10 });
    await addToCart(token, p.id, 3);
    const before = notificationService.outbox.length;
    await checkout(token).expect(201);

    const fresh = await prisma.product.findUnique({ where: { id: p.id } });
    expect(fresh).toMatchObject({ stockQuantity: 9, isLowStock: true });
    expect(notificationService.outbox.slice(before).some((m) => /Low stock/.test(m.subject))).toBe(true);
    expect(await prisma.auditLog.count({ where: { action: 'PRODUCT_LOW_STOCK', entityId: String(p.id) } })).toBe(1);
  });
});

describe('Order history', () => {
  test('customers see only their own orders', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const p = await createProduct();
    await addToCart(alice.token, p.id, 1);
    const order = (await checkout(alice.token)).body.data;

    const list = await request(app).get('/api/orders').set(auth(alice.token)).expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);

    expect((await request(app).get('/api/orders').set(auth(bob.token)).expect(200)).body.data).toHaveLength(0);
    await request(app).get(`/api/orders/${order.id}`).set(auth(bob.token)).expect(404);
    await request(app).post(`/api/orders/${order.id}/cancel`).set(auth(bob.token)).expect(404);
  });
});
