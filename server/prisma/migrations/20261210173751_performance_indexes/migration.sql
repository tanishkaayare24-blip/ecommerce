-- AlterTable
ALTER TABLE `products` ADD COLUMN `sales_count` INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX `idx_orders_status_created` ON `orders`(`status`, `created_at`);

-- CreateIndex
CREATE INDEX `idx_orders_created` ON `orders`(`created_at`);

-- CreateIndex
CREATE INDEX `idx_orders_user_created` ON `orders`(`user_id`, `created_at`);

-- CreateIndex
CREATE INDEX `idx_products_category_active_price` ON `products`(`category_id`, `is_active`, `price`);

-- CreateIndex
CREATE INDEX `idx_products_active_created` ON `products`(`is_active`, `created_at`);

-- CreateIndex
CREATE INDEX `idx_products_active_price` ON `products`(`is_active`, `price`);

-- CreateIndex
CREATE INDEX `idx_products_active_sales` ON `products`(`is_active`, `sales_count`);

-- CreateIndex
CREATE FULLTEXT INDEX `ft_products_name_description` ON `products`(`name`, `description`);

-- Backfill: units sold per product from non-cancelled orders.
-- Kept up to date afterwards by checkout (+qty) and cancellation (-qty).
UPDATE `products` p
LEFT JOIN (
  SELECT oi.`product_id`, SUM(oi.`quantity`) AS sold
  FROM `order_items` oi
  JOIN `orders` o ON o.`id` = oi.`order_id`
  WHERE o.`status` <> 'CANCELLED' AND oi.`product_id` IS NOT NULL
  GROUP BY oi.`product_id`
) s ON s.`product_id` = p.`id`
SET p.`sales_count` = COALESCE(s.sold, 0);
