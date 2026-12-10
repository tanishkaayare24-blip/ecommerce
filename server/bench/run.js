/* eslint-disable no-console */
/**
 * HTTP benchmark for the product search and admin order list endpoints.
 *
 *   npm run bench -- --label after                       -> bench/results-after.json
 *   npm run bench -- --label before --server-dir ../.bench-baseline/server --db ecommerce_baseline
 *                                                         -> bench/results-before.json
 *   (run `node bench/setup-baseline.js` once to create the baseline worktree + DB)
 *
 * Starts the API as a child process (NODE_ENV=production, logging off), logs in as the
 * seeded admin, then runs every scenario with autocannon: a warm-up (discarded) followed
 * by the measured run. The whole suite is repeated --repeat times (default 3) and the
 * report uses the median run per scenario, because single runs on a laptop are noisy.
 * p95 is computed from every individual response time. Requests send
 * `Accept-Encoding: gzip` like a browser does.
 *
 * Options: --label, --repeat 3, --duration 10, --warmup 3, --connections 10,
 *          --server-dir <path>, --db <database name>, --only a,b,c, --port 4555
 */
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const autocannon = require('autocannon');

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const LABEL = args.label || 'run';
const REPEAT = Number(args.repeat || 3);
const DURATION = Number(args.duration || 10);
const WARMUP = Number(args.warmup || 3);
const CONNECTIONS = Number(args.connections || 10);
const PORT = Number(args.port || 4555);
const ONLY = args.only ? args.only.split(',') : null;
const SERVER_DIR = path.resolve(path.join(__dirname, '..'), args['server-dir'] || '.');
const BASE = `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.resolve(__dirname, '..', '..', 'bench');

function databaseUrl() {
  const url = new URL(process.env.DATABASE_URL);
  if (args.db) url.pathname = `/${args.db}`;
  return url.toString();
}

// Deterministic rotating inputs so every run sends the same request mix.
const KEYWORDS = ['steel', 'wooden', 'chair', 'soft', 'bike', 'gloves', 'ergonomic', 'cotton', 'granite', 'shoes'];
const CATEGORIES = ['electronics', 'books', 'garden', 'shoes', 'audio', 'tools', 'fitness', 'beauty'];
const rotate = (fn) => {
  let i = 0;
  return () => fn(i++);
};

function scenarios({ keysetCursors = [] } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 90 * 86400e3).toISOString().slice(0, 10);
  return [
    { name: 'products_keyword_search', group: 'Product search', path: rotate((i) => `/api/products?q=${KEYWORDS[i % KEYWORDS.length]}&sort=newest&page=1&pageSize=24`) },
    { name: 'products_category_price_filter', group: 'Product search', path: rotate((i) => `/api/products?category=${CATEGORIES[i % CATEGORIES.length]}&minPrice=100&maxPrice=800&sort=price_asc&page=${(i % 3) + 1}&pageSize=24`) },
    { name: 'products_popularity_sort', group: 'Product search', path: rotate((i) => `/api/products?sort=popularity&page=${(i % 10) + 1}&pageSize=24`) },
    { name: 'products_browse_newest', group: 'Product search', path: rotate((i) => `/api/products?sort=newest&page=${(i % 20) + 1}&pageSize=24`) },
    { name: 'product_detail', group: 'Product detail', path: rotate((i) => `/api/products/${((i * 37) % 4900) + 1}`) },
    { name: 'categories', group: 'Product detail', path: () => '/api/categories' },
    { name: 'admin_orders_list', group: 'Admin orders', auth: true, path: rotate((i) => `/api/admin/orders?page=${(i % 10) + 1}&pageSize=25`) },
    { name: 'admin_orders_status_date_filter', group: 'Admin orders', auth: true, path: rotate((i) => `/api/admin/orders?status=${['SHIPPED', 'DELIVERED', 'PENDING'][i % 3]}&from=${from}&to=${today}&pageSize=25`) },
    { name: 'admin_orders_customer_filter', group: 'Admin orders', auth: true, path: rotate((i) => `/api/admin/orders?customer=customer${(i % 50) + 1}@&pageSize=25`) },
    { name: 'admin_orders_deep_page', group: 'Admin orders', auth: true, path: rotate((i) => `/api/admin/orders?page=${60 + (i % 10)}&pageSize=25`) },
    // Same pages 60-69 as above, but fetched by keyset cursor. Only exists once the API supports cursors.
    ...(keysetCursors.length
      ? [{ name: 'admin_orders_deep_keyset', group: 'Admin orders', auth: true, path: rotate((i) => `/api/admin/orders?pageSize=25&cursor=${keysetCursors[i % keysetCursors.length]}`) }]
      : []),
  ].filter((s) => !ONLY || ONLY.includes(s.name));
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

const round = (n) => Number(n.toFixed(2));
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function runOnce(scenario, token, duration) {
  return new Promise((resolve, reject) => {
    const times = [];
    let bytes = 0;
    const headers = { 'accept-encoding': 'gzip', ...(scenario.auth ? { authorization: `Bearer ${token}` } : {}) };
    const instance = autocannon(
      {
        url: BASE,
        connections: CONNECTIONS,
        duration,
        headers,
        requests: [{ method: 'GET', setupRequest: (req) => ({ ...req, path: scenario.path() }) }],
      },
      (err, result) => {
        if (err) return reject(err);
        times.sort((a, b) => a - b);
        const avg = times.reduce((s, t) => s + t, 0) / (times.length || 1);
        resolve({
          requests: times.length,
          requestsPerSec: round(result.requests.average),
          latencyAvgMs: round(avg),
          latencyP50Ms: round(percentile(times, 50)),
          latencyP95Ms: round(percentile(times, 95)),
          latencyP99Ms: round(percentile(times, 99)),
          avgResponseBytes: Math.round(bytes / (times.length || 1)),
          non2xx: result.non2xx,
          errors: result.errors,
        });
      },
    );
    instance.on('response', (client, statusCode, resBytes, responseTime) => {
      times.push(responseTime);
      bytes += resBytes;
    });
  });
}

async function waitForHealth(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('API did not become healthy in time');
}

async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@shop.dev', password: 'Admin123!' }),
  });
  const body = await res.json();
  if (!body.success) throw new Error(`Login failed: ${JSON.stringify(body.error)}. Did you run npm run seed?`);
  return body.data.accessToken;
}

/** Cursors pointing at pages 60..69 (the nextCursor of pages 59..68), if the API returns them. */
async function fetchKeysetCursors(token) {
  const cursors = [];
  for (let page = 59; page <= 68; page++) {
    const res = await fetch(`${BASE}/api/admin/orders?page=${page}&pageSize=25`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const body = await res.json();
    if (!body.meta?.nextCursor) return [];
    cursors.push(encodeURIComponent(body.meta.nextCursor));
  }
  return cursors;
}

function meta() {
  const git = (cmd, cwd) => {
    try {
      return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      return null;
    }
  };
  return {
    label: LABEL,
    date: new Date().toISOString(),
    serverCodeCommit: git('git rev-parse --short HEAD', SERVER_DIR),
    serverCodeDirty: Boolean(git('git status --porcelain -- src', SERVER_DIR)),
    database: new URL(databaseUrl()).pathname.slice(1),
    node: process.version,
    os: `${os.type()} ${os.release()}`,
    cpu: `${os.cpus()[0].model} x${os.cpus().length}`,
    memoryGb: Math.round(os.totalmem() / 1e9),
    settings: { repeat: REPEAT, connections: CONNECTIONS, durationSec: DURATION, warmupSec: WARMUP, acceptEncoding: 'gzip' },
  };
}

async function main() {
  const server = spawn(process.execPath, [path.join(SERVER_DIR, 'src', 'server.js')], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl(),
      PORT: String(PORT),
      NODE_ENV: 'production',
      LOG_LEVEL: 'silent',
      LOGIN_RATE_LIMIT_MAX: '1000',
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const stop = () => server.kill();
  process.on('exit', stop);

  try {
    await waitForHealth();
    const token = await login();
    const keysetCursors = await fetchKeysetCursors(token);
    const list = scenarios({ keysetCursors });
    const runs = Object.fromEntries(list.map((s) => [s.name, []]));

    for (let r = 1; r <= REPEAT; r++) {
      console.log(`Run ${r}/${REPEAT}`);
      for (const s of list) {
        process.stdout.write(`  ${s.name.padEnd(34)} `);
        if (WARMUP > 0) await runOnce(s, token, WARMUP);
        const res = await runOnce(s, token, DURATION);
        runs[s.name].push(res);
        console.log(
          `avg ${String(res.latencyAvgMs).padStart(7)} ms  p95 ${String(res.latencyP95Ms).padStart(7)} ms  ` +
            `${String(res.requestsPerSec).padStart(7)} req/s  ${res.avgResponseBytes} B${res.non2xx ? `  non2xx=${res.non2xx}` : ''}`,
        );
      }
    }

    const results = {};
    for (const s of list) {
      const rs = runs[s.name];
      results[s.name] = {
        group: s.group,
        // Medians across repeated runs (what REPORT.md uses)
        latencyAvgMs: round(median(rs.map((x) => x.latencyAvgMs))),
        latencyP95Ms: round(median(rs.map((x) => x.latencyP95Ms))),
        latencyP99Ms: round(median(rs.map((x) => x.latencyP99Ms))),
        requestsPerSec: round(median(rs.map((x) => x.requestsPerSec))),
        avgResponseBytes: Math.round(median(rs.map((x) => x.avgResponseBytes))),
        non2xxPerRun: rs.map((x) => x.non2xx),
        runs: rs,
      };
    }

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const file = path.join(OUT_DIR, `results-${LABEL}.json`);
    fs.writeFileSync(file, `${JSON.stringify({ meta: meta(), results }, null, 2)}\n`);
    console.log(`\nWrote ${path.relative(process.cwd(), file)}`);
  } finally {
    stop();
  }
}

console.log(
  `Benchmark "${LABEL}": ${REPEAT} x (${CONNECTIONS} connections, ${DURATION}s per scenario + ${WARMUP}s warm-up)\n` +
    `Server code: ${SERVER_DIR}\n`,
);
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
