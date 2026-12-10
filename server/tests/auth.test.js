const { app, request, prisma, resetDb, createUser, auth } = require('./helpers');

beforeAll(resetDb);
afterAll(() => prisma.$disconnect());

function getRefreshCookie(res) {
  const cookies = res.headers['set-cookie'] || [];
  return cookies.find((c) => c.startsWith('refresh_token='));
}

describe('Auth flow', () => {
  const creds = { email: 'Jane@Example.com', password: 'Secret123', name: 'Jane Doe' };
  let accessToken;
  let refreshCookie;

  test('register creates a customer, returns access token and sets httpOnly refresh cookie', async () => {
    const res = await request(app).post('/api/auth/register').send(creds).expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.error).toBeNull();
    expect(res.body.data.user).toMatchObject({ email: 'jane@example.com', role: 'CUSTOMER' });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.accessToken).toEqual(expect.any(String));

    refreshCookie = getRefreshCookie(res);
    expect(refreshCookie).toMatch(/HttpOnly/i);
    expect(refreshCookie).toMatch(/Path=\/api\/auth/);
  });

  test('register rejects a duplicate email with 409', async () => {
    const res = await request(app).post('/api/auth/register').send(creds).expect(409);
    expect(res.body).toMatchObject({ success: false, data: null, error: { code: 'CONFLICT' } });
  });

  test('register validates the body with 422 and field details', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'bad', password: 'short', name: '' })
      .expect(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password', 'name']));
  });

  test('login with correct credentials returns tokens', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: creds.email, password: creds.password })
      .expect(200);
    accessToken = res.body.data.accessToken;
    refreshCookie = getRefreshCookie(res);
    expect(accessToken).toBeTruthy();
  });

  test('login with wrong password returns 401 with a generic message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: creds.email, password: 'WrongPass1' })
      .expect(401);
    expect(res.body.error).toMatchObject({ code: 'UNAUTHORIZED', message: 'Invalid email or password' });
  });

  test('GET /me returns the current user', async () => {
    const res = await request(app).get('/api/auth/me').set(auth(accessToken)).expect(200);
    expect(res.body.data).toMatchObject({ email: 'jane@example.com', role: 'CUSTOMER' });
  });

  test('GET /me without a token is 401', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set(auth('garbage')).expect(401);
  });

  test('refresh rotates the refresh token; reusing the old one revokes all sessions', async () => {
    const first = await request(app).post('/api/auth/refresh').set('Cookie', refreshCookie).expect(200);
    const rotated = getRefreshCookie(first);
    expect(rotated).toBeTruthy();
    expect(rotated).not.toEqual(refreshCookie);

    // Replaying the old (already rotated) token is treated as theft.
    await request(app).post('/api/auth/refresh').set('Cookie', refreshCookie).expect(401);
    // ...which also killed the new token.
    await request(app).post('/api/auth/refresh').set('Cookie', rotated).expect(401);
  });

  test('logout revokes the refresh token and clears the cookie', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: creds.email, password: creds.password })
      .expect(200);
    const cookie = getRefreshCookie(login);

    const res = await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(200);
    expect(getRefreshCookie(res)).toMatch(/refresh_token=;/);
    await request(app).post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });

  test('refresh without a cookie is 401', async () => {
    await request(app).post('/api/auth/refresh').expect(401);
  });
});

describe('Login rate limiting', () => {
  test('blocks after too many failed attempts for the same email', async () => {
    const { user } = await createUser({ email: 'ratelimited@test.dev' });
    const max = Number(process.env.LOGIN_RATE_LIMIT_MAX);
    for (let i = 0; i < max; i++) {
      await request(app).post('/api/auth/login').send({ email: user.email, password: 'nope' }).expect(401);
    }
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'Password123' })
      .expect(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
