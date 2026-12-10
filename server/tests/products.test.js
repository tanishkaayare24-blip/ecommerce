const { app, request, prisma, resetDb, createCategory, createProduct } = require('./helpers');

let laptops;
let phones;

beforeAll(async () => {
  await resetDb();
  laptops = await createCategory({ name: 'Laptops', slug: 'laptops' });
  phones = await createCategory({ name: 'Phones', slug: 'phones' });
  await createProduct({ categoryId: laptops.id, name: 'Ultralight Laptop', description: 'Thin and fast', price: '999.00', sku: 'L-1' });
  await createProduct({ categoryId: laptops.id, name: 'Gaming Laptop', description: 'RGB everything', price: '1499.00', sku: 'L-2' });
  await createProduct({ categoryId: phones.id, name: 'Budget Phone', description: 'Great battery, ultralight', price: '199.00', sku: 'P-1' });
  await createProduct({ categoryId: phones.id, name: 'Hidden Phone', description: 'inactive', price: '50.00', sku: 'P-2', isActive: false });
});
afterAll(() => prisma.$disconnect());

describe('GET /api/products', () => {
  test('lists active products with pagination meta', async () => {
    const res = await request(app).get('/api/products').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.meta).toMatchObject({ page: 1, total: 3, totalPages: 1 });
    expect(res.body.data.map((p) => p.sku)).not.toContain('P-2');
  });

  test('keyword search matches name and description', async () => {
    const res = await request(app).get('/api/products').query({ q: 'ultralight' }).expect(200);
    expect(res.body.data.map((p) => p.sku).sort()).toEqual(['L-1', 'P-1']);
  });

  test('filters by category slug and price range, sorts by price', async () => {
    const res = await request(app)
      .get('/api/products')
      .query({ category: 'laptops', minPrice: 500, maxPrice: 2000, sort: 'price_desc' })
      .expect(200);
    expect(res.body.data.map((p) => p.sku)).toEqual(['L-2', 'L-1']);
    expect(res.body.data[0].price).toBe(1499);
  });

  test('unknown category returns an empty list', async () => {
    const res = await request(app).get('/api/products').query({ category: 'nope' }).expect(200);
    expect(res.body.data).toEqual([]);
  });

  test('invalid query params are rejected with 422', async () => {
    const res = await request(app).get('/api/products').query({ minPrice: 100, maxPrice: 10 }).expect(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    await request(app).get('/api/products').query({ sort: 'bogus' }).expect(422);
  });

  test('paginates', async () => {
    const res = await request(app).get('/api/products').query({ pageSize: 2, page: 2, sort: 'price_asc' }).expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
  });
});

describe('GET /api/products/:id', () => {
  test('returns product detail with related products', async () => {
    const product = await prisma.product.findUnique({ where: { sku: 'L-1' } });
    const res = await request(app).get(`/api/products/${product.id}`).expect(200);
    expect(res.body.data).toMatchObject({ sku: 'L-1', description: 'Thin and fast', category: { slug: 'laptops' } });
    expect(res.body.data.related.map((p) => p.sku)).toEqual(['L-2']);
  });

  test('inactive or missing products are 404', async () => {
    const hidden = await prisma.product.findUnique({ where: { sku: 'P-2' } });
    await request(app).get(`/api/products/${hidden.id}`).expect(404);
    await request(app).get('/api/products/999999').expect(404);
  });
});

describe('GET /api/categories', () => {
  test('lists categories with active product counts', async () => {
    const res = await request(app).get('/api/categories').expect(200);
    const bySlug = Object.fromEntries(res.body.data.map((c) => [c.slug, c.productCount]));
    expect(bySlug).toEqual({ laptops: 2, phones: 1 });
  });
});
