const { app, request, prisma, resetDb, createUser, createCategory, createProduct, auth } = require('./helpers');

const SHIPPING = { name: 'Jane', line1: '1 Main St', city: 'Town', postcode: '12345', country: 'USA' };
const CARD = { cardNumber: '4242424242424242', expiry: '12/30', cvc: '123', nameOnCard: 'Jane' };

let customer;
let admin;
let superAdmin;
let category;

beforeAll(async () => {
  await resetDb();
  customer = await createUser({ role: 'CUSTOMER' });
  admin = await createUser({ role: 'ADMIN' });
  superAdmin = await createUser({ role: 'SUPER_ADMIN' });
  category = await createCategory({ name: 'Gadgets', slug: 'gadgets' });
});
afterAll(() => prisma.$disconnect());

async function placeOrder(token, productId, { pay = false } = {}) {
  await request(app).post('/api/cart/items').set(auth(token)).send({ productId, quantity: 1 }).expect(200);
  const order = (await request(app).post('/api/orders/checkout').set(auth(token)).send({ shipping: SHIPPING }).expect(201)).body.data;
  if (pay) await request(app).post(`/api/orders/${order.id}/pay`).set(auth(token)).send(CARD).expect(200);
  return order;
}

describe('Role-based authorization', () => {
  const adminEndpoints = [
    ['get', '/api/admin/stats/overview'],
    ['get', '/api/admin/products'],
    ['post', '/api/admin/products'],
    ['get', '/api/admin/orders'],
    ['post', '/api/admin/orders/bulk-status'],
    ['get', '/api/admin/users'],
    ['get', '/api/admin/audit-logs'],
  ];

  test.each(adminEndpoints)('%s %s is 401 without a token', async (method, url) => {
    const res = await request(app)[method](url).expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test.each(adminEndpoints)('%s %s is 403 for a CUSTOMER', async (method, url) => {
    const res = await request(app)[method](url).set(auth(customer.token)).send({}).expect(403);
    expect(res.body).toMatchObject({ success: false, error: { code: 'FORBIDDEN' } });
  });

  test('ADMIN and SUPER_ADMIN can access admin routes', async () => {
    await request(app).get('/api/admin/stats/overview').set(auth(admin.token)).expect(200);
    await request(app).get('/api/admin/stats/overview').set(auth(superAdmin.token)).expect(200);
  });

  test('only SUPER_ADMIN can change roles', async () => {
    await request(app).patch(`/api/admin/users/${customer.user.id}/role`).set(auth(admin.token)).send({ role: 'ADMIN' }).expect(403);

    const res = await request(app)
      .patch(`/api/admin/users/${customer.user.id}/role`)
      .set(auth(superAdmin.token))
      .send({ role: 'ADMIN' })
      .expect(200);
    expect(res.body.data.role).toBe('ADMIN');

    const log = await prisma.auditLog.findFirst({ where: { action: 'USER_ROLE_CHANGED' } });
    expect(log).toMatchObject({ actorId: superAdmin.user.id, changes: { role: { from: 'CUSTOMER', to: 'ADMIN' } } });

    // revert
    await request(app).patch(`/api/admin/users/${customer.user.id}/role`).set(auth(superAdmin.token)).send({ role: 'CUSTOMER' }).expect(200);
  });

  test('a SUPER_ADMIN cannot change their own role', async () => {
    await request(app).patch(`/api/admin/users/${superAdmin.user.id}/role`).set(auth(superAdmin.token)).send({ role: 'CUSTOMER' }).expect(400);
  });
});

describe('Admin products', () => {
  let productId;

  test('create, update and deactivate a product, each audited', async () => {
    const createRes = await request(app)
      .post('/api/admin/products')
      .set(auth(admin.token))
      .send({
        sku: 'NEW-1', name: 'New Widget', description: 'Shiny', price: 12.5, stockQuantity: 5,
        categoryId: category.id, imageUrls: ['https://example.com/a.jpg'],
      })
      .expect(201);
    productId = createRes.body.data.id;
    expect(createRes.body.data).toMatchObject({ sku: 'NEW-1', price: 12.5, isLowStock: true, images: [{ url: 'https://example.com/a.jpg' }] });

    const upd = await request(app).put(`/api/admin/products/${productId}`).set(auth(admin.token)).send({ price: 15, stockQuantity: 50 }).expect(200);
    expect(upd.body.data).toMatchObject({ price: 15, stockQuantity: 50, isLowStock: false });

    const updLog = await prisma.auditLog.findFirst({ where: { action: 'PRODUCT_UPDATED', entityId: String(productId) } });
    expect(updLog.changes).toMatchObject({ price: { from: 12.5, to: 15 }, stockQuantity: { from: 5, to: 50 } });

    await request(app).delete(`/api/admin/products/${productId}`).set(auth(admin.token)).expect(200);
    await request(app).get(`/api/products/${productId}`).expect(404); // hidden from shop
    await request(app).get(`/api/admin/products/${productId}`).set(auth(admin.token)).expect(200); // still visible to admin
  });

  test('duplicate SKU is a 409, bad body is a 422', async () => {
    await request(app)
      .post('/api/admin/products')
      .set(auth(admin.token))
      .send({ sku: 'NEW-1', name: 'Dup', description: 'x', price: 1, stockQuantity: 1, categoryId: category.id })
      .expect(409);
    await request(app).post('/api/admin/products').set(auth(admin.token)).send({ sku: '!', price: -1 }).expect(422);
  });

  test('stock adjustments: absolute and delta, never negative, audited', async () => {
    const p = await createProduct({ categoryId: category.id, stockQuantity: 20 });
    let res = await request(app).patch(`/api/admin/products/${p.id}/stock`).set(auth(admin.token)).send({ delta: -15, reason: 'Damaged' }).expect(200);
    expect(res.body.data).toMatchObject({ stockQuantity: 5, isLowStock: true });
    res = await request(app).patch(`/api/admin/products/${p.id}/stock`).set(auth(admin.token)).send({ stockQuantity: 100 }).expect(200);
    expect(res.body.data).toMatchObject({ stockQuantity: 100, isLowStock: false });
    await request(app).patch(`/api/admin/products/${p.id}/stock`).set(auth(admin.token)).send({ delta: -1000 }).expect(400);
    expect(await prisma.auditLog.count({ where: { action: 'STOCK_ADJUSTED', entityId: String(p.id) } })).toBe(2);
  });

  test('CSV import upserts by SKU and reports bad rows with line numbers', async () => {
    const existing = await createProduct({ categoryId: category.id, sku: 'CSV-EXISTING', price: '1.00', stockQuantity: 1 });
    const csv = [
      'sku,name,description,price,stock_quantity,category,image_url,is_active',
      'CSV-1,Imported One,Desc,9.99,40,gadgets,https://example.com/1.jpg,true',
      'CSV-EXISTING,Renamed,Desc,2.50,7,Gadgets,,true',
      'CSV-BAD,Bad Price,Desc,-3,1,gadgets,,true',
      'CSV-2,Unknown Cat,Desc,3.00,1,nope,,true',
    ].join('\n');

    const res = await request(app)
      .post('/api/admin/products/import')
      .set(auth(admin.token))
      .attach('file', Buffer.from(csv), { filename: 'products.csv', contentType: 'text/csv' })
      .expect(200);

    expect(res.body.data).toMatchObject({ totalRows: 4, created: 1, updated: 1, rejected: 2 });
    expect(res.body.data.errors.map((e) => e.line)).toEqual([4, 5]);

    const updated = await prisma.product.findUnique({ where: { id: existing.id } });
    expect(updated).toMatchObject({ name: 'Renamed', stockQuantity: 7, isLowStock: true });
    expect(Number(updated.price)).toBe(2.5);
    expect(await prisma.product.findUnique({ where: { sku: 'CSV-1' }, include: { images: true } })).toMatchObject({
      stockQuantity: 40,
      images: [expect.objectContaining({ url: 'https://example.com/1.jpg' })],
    });
  });

  test('import rejects a missing file', async () => {
    await request(app).post('/api/admin/products/import').set(auth(admin.token)).expect(400);
  });
});

describe('Admin orders', () => {
  let paidOrder;
  let pendingOrder;

  beforeAll(async () => {
    const buyer = await createUser();
    const p = await createProduct({ categoryId: category.id, stockQuantity: 100, price: '25.00' });
    paidOrder = await placeOrder(buyer.token, p.id, { pay: true });
    pendingOrder = await placeOrder(buyer.token, p.id);
  });

  test('lists orders with customer info and filters by status, customer and date', async () => {
    let res = await request(app).get('/api/admin/orders').set(auth(admin.token)).expect(200);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
    expect(res.body.data[0]).toMatchObject({ customer: expect.objectContaining({ email: expect.any(String) }), itemCount: 1 });

    res = await request(app).get('/api/admin/orders').query({ status: 'PENDING' }).set(auth(admin.token)).expect(200);
    expect(res.body.data.every((o) => o.status === 'PENDING')).toBe(true);

    res = await request(app).get('/api/admin/orders').query({ customer: 'nobody-matches' }).set(auth(admin.token)).expect(200);
    expect(res.body.data).toHaveLength(0);

    const today = new Date().toISOString().slice(0, 10);
    res = await request(app).get('/api/admin/orders').query({ from: today, to: today }).set(auth(admin.token)).expect(200);
    expect(res.body.data.map((o) => o.id)).toEqual(expect.arrayContaining([paidOrder.id, pendingOrder.id]));
  });

  test('status change follows the state machine and is recorded with the admin as actor', async () => {
    const res = await request(app).patch(`/api/admin/orders/${paidOrder.id}/status`).set(auth(admin.token)).send({ status: 'SHIPPED', note: 'UPS 1Z999' }).expect(200);
    expect(res.body.data.status).toBe('SHIPPED');
    expect(res.body.data.statusHistory.at(-1)).toMatchObject({ toStatus: 'SHIPPED', note: 'UPS 1Z999', changedBy: { id: admin.user.id } });

    // Illegal jump
    await request(app).patch(`/api/admin/orders/${paidOrder.id}/status`).set(auth(admin.token)).send({ status: 'PENDING' }).expect(409);
    // Unpaid orders can't be confirmed
    await request(app).patch(`/api/admin/orders/${pendingOrder.id}/status`).set(auth(admin.token)).send({ status: 'CONFIRMED' }).expect(409);
  });

  test('bulk status update reports per-order success and failure', async () => {
    const res = await request(app)
      .post('/api/admin/orders/bulk-status')
      .set(auth(admin.token))
      .send({ orderIds: [paidOrder.id, pendingOrder.id, 999999], status: 'DELIVERED' })
      .expect(200);
    expect(res.body.data.succeeded).toEqual([paidOrder.id]);
    expect(res.body.data.failed.map((f) => f.id)).toEqual([pendingOrder.id, 999999]);
  });

  test('admin cancelling a paid order refunds and restocks', async () => {
    const buyer = await createUser();
    const p = await createProduct({ categoryId: category.id, stockQuantity: 10 });
    const order = await placeOrder(buyer.token, p.id, { pay: true });
    const res = await request(app).patch(`/api/admin/orders/${order.id}/status`).set(auth(admin.token)).send({ status: 'CANCELLED' }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED' });
    expect((await prisma.product.findUnique({ where: { id: p.id } })).stockQuantity).toBe(10);
  });
});

describe('Dashboard stats and audit log', () => {
  test('overview returns the KPI cards', async () => {
    const res = await request(app).get('/api/admin/stats/overview').set(auth(admin.token)).expect(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        revenue: expect.any(Number),
        ordersToday: expect.any(Number),
        pendingOrders: expect.any(Number),
        lowStockItems: expect.any(Number),
      }),
    );
    expect(res.body.data.ordersToday).toBeGreaterThanOrEqual(3);
  });

  test('sales series has one point per day', async () => {
    const res = await request(app).get('/api/admin/stats/sales').query({ days: 14 }).set(auth(admin.token)).expect(200);
    expect(res.body.data).toHaveLength(14);
    expect(res.body.data.at(-1).revenue).toBeGreaterThan(0);
  });

  test('audit log lists who changed what', async () => {
    const res = await request(app).get('/api/admin/audit-logs').query({ entityType: 'Product' }).set(auth(admin.token)).expect(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0]).toHaveProperty('actor');
    expect(res.body.data.every((l) => l.entityType === 'Product')).toBe(true);
  });
});

describe('Phase 7: keyset pagination and cache invalidation', () => {
  test('cursor pagination walks every order exactly once, newest first', async () => {
    const all = (await request(app).get('/api/admin/orders').query({ pageSize: 100 }).set(auth(admin.token)).expect(200)).body.data.map((o) => o.id);
    const seen = [];
    let cursor;
    do {
      const res = await request(app).get('/api/admin/orders').query({ pageSize: 2, ...(cursor ? { cursor } : {}) }).set(auth(admin.token)).expect(200);
      seen.push(...res.body.data.map((o) => o.id));
      cursor = res.body.meta.nextCursor;
    } while (cursor);
    expect(seen).toEqual(all);
  });

  test('product detail cache is invalidated by admin stock changes', async () => {
    const p = await createProduct({ categoryId: category.id, stockQuantity: 30 });
    expect((await request(app).get(`/api/products/${p.id}`).expect(200)).body.data.stockQuantity).toBe(30);
    await request(app).patch(`/api/admin/products/${p.id}/stock`).set(auth(admin.token)).send({ stockQuantity: 3 }).expect(200);
    expect((await request(app).get(`/api/products/${p.id}`).expect(200)).body.data.stockQuantity).toBe(3);
  });

  test('checkout and cancel keep sales_count in sync', async () => {
    const buyer = await createUser();
    const p = await createProduct({ categoryId: category.id, stockQuantity: 10 });
    await request(app).post('/api/cart/items').set(auth(buyer.token)).send({ productId: p.id, quantity: 3 }).expect(200);
    const order = (await request(app).post('/api/orders/checkout').set(auth(buyer.token)).send({ shipping: SHIPPING }).expect(201)).body.data;
    expect((await prisma.product.findUnique({ where: { id: p.id } })).salesCount).toBe(3);
    await request(app).post(`/api/orders/${order.id}/cancel`).set(auth(buyer.token)).expect(200);
    expect((await prisma.product.findUnique({ where: { id: p.id } })).salesCount).toBe(0);
  });
});
