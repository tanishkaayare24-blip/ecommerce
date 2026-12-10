/* eslint-disable no-console */
/**
 * Recreates the pre-optimization environment so the "before" numbers can be reproduced
 * at any time, side by side with the optimized code:
 *
 *   1. git worktree of the last commit before Phase 7 -> <repo>/.bench-baseline
 *      (Node resolves modules from <repo>/node_modules, so no extra install is needed)
 *   2. database `ecommerce_baseline`: all migrations + the same deterministic seed, then
 *      the Phase 7 indexes are DROPPED so it has exactly the Phase 1-6 indexes.
 *      (The unused sales_count column stays; the baseline code never reads it.)
 *
 * Then:  npm run bench -- --label before --server-dir ../.bench-baseline/server --db ecommerce_baseline
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SERVER = path.join(ROOT, 'server');
const WORKTREE = path.join(ROOT, '.bench-baseline');
const DB = 'ecommerce_baseline';

const PHASE7_INDEXES = [
  ['orders', 'idx_orders_status_created'],
  ['orders', 'idx_orders_created'],
  ['orders', 'idx_orders_user_created'],
  ['products', 'idx_products_category_active_price'],
  ['products', 'idx_products_active_created'],
  ['products', 'idx_products_active_price'],
  ['products', 'idx_products_active_sales'],
  ['products', 'ft_products_name_description'],
];

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', cwd: ROOT, ...opts });

function baselineCommit() {
  const out = execSync('git log --format=%h --grep="^Phase 6:"', { cwd: ROOT }).toString().trim().split('\n')[0];
  if (!out) throw new Error('Could not find the "Phase 6:" commit');
  return out;
}

async function main() {
  const commit = baselineCommit();
  console.log(`Baseline commit: ${commit}`);

  if (fs.existsSync(WORKTREE)) sh(`git worktree remove --force "${WORKTREE}"`);
  sh(`git worktree add --detach "${WORKTREE}" ${commit}`);

  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `/${DB}`;
  const env = { ...process.env, DATABASE_URL: url.toString() };

  const { PrismaClient } = require('@prisma/client');
  const admin = new PrismaClient();
  await admin.$executeRawUnsafe(`CREATE DATABASE IF NOT EXISTS \`${DB}\``);
  await admin.$disconnect();

  // Non-destructive: applies any missing migrations. The seed then truncates and refills
  // only this dedicated benchmark database.
  sh('npx prisma migrate deploy', { cwd: SERVER, env });
  sh('node prisma/seed.js', { cwd: SERVER, env });

  const db = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  // MySQL auto-creates an index for each FK and silently drops it once another index can
  // serve the FK (here: the Phase 7 composites). Recreate the original single-column FK
  // indexes first so the Phase 7 ones can be dropped and the schema matches Phase 6 exactly.
  await db.$executeRawUnsafe('CREATE INDEX `products_category_id_fkey` ON `products`(`category_id`)');
  await db.$executeRawUnsafe('CREATE INDEX `orders_user_id_fkey` ON `orders`(`user_id`)');
  for (const [table, index] of PHASE7_INDEXES) {
    await db.$executeRawUnsafe(`DROP INDEX \`${index}\` ON \`${table}\``);
  }
  const remaining = await db.$queryRawUnsafe(
    `SELECT TABLE_NAME AS t, INDEX_NAME AS i FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = '${DB}' AND TABLE_NAME IN ('products','orders') GROUP BY t, i ORDER BY t, i`,
  );
  await db.$disconnect();
  console.log('Baseline indexes on products/orders:', remaining.map((r) => `${r.t}.${r.i}`).join(', '));
  console.log(`\nReady. Run:\n  npm run bench -- --label before --server-dir ../.bench-baseline/server --db ${DB}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
