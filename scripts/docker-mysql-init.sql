-- Prisma migrate dev needs to create a shadow database, and tests use ecommerce_test.
CREATE DATABASE IF NOT EXISTS ecommerce_test;
GRANT ALL PRIVILEGES ON *.* TO 'shop'@'%';
FLUSH PRIVILEGES;
