const { execSync } = require('child_process');
const path = require('path');

// Apply all migrations to the test database once per `jest` run.
module.exports = async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const url =
    process.env.TEST_DATABASE_URL || 'mysql://shop:shop_password@localhost:3306/ecommerce_test';
  execSync('npx prisma migrate deploy', {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
};
