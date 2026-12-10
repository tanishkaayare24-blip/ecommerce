# Order-handling workload: before vs after automation

This document explains which order-handling steps were manual, which are now automatic or
bulk, and counts the admin steps for three common tasks.

## How to read the numbers

- **"Before" is a modeled manual process**, not a measurement of a previous system. It
  describes how an admin would handle the same work in a store without these automations
  (separate payment dashboard, editing stock by hand, writing emails). Every step is listed
  so you can disagree with any of them.
- **"After" is counted in this app's UI.** A *step* is one click, one field
  selection or one confirmation dialog. Typing a note or search text counts as one step.
- Average order size comes from the seed data: 4,995 order lines / 2,000 orders =
  **2.5 lines per order**.
- These are step counts, not timed user studies. They show how much work an admin has to
  do, not seconds saved.

## Which steps were manual and what happens now

| Step | Before (manual) | After | Where it happens |
|---|---|---|---|
| Confirm a paid order | Admin checks the payment dashboard, then sets the order to CONFIRMED | **Automatic**: successful payment moves PENDING to CONFIRMED in the same transaction | `order.service.js` `pay()`; `AUTO_CONFIRM_PAID_ORDERS` |
| Decrement stock for a sale | Admin edits each product's stock | **Automatic**: atomic conditional `UPDATE` inside the checkout transaction (can't oversell) | `checkout()`, `inventory.repository.js` |
| Restock on cancel | Admin edits each product's stock back | **Automatic**: every line is restocked in the same transaction as the status change | `applyTransition()` |
| Refund on cancel | Admin refunds in the payment dashboard | **Automatic**: payment status set to REFUNDED (mock gateway) | `applyTransition()` |
| Notify the customer | Admin writes an email | **Automatic**: confirmation, status-change and cancellation emails (stub logged to console) | `notification.service.js` |
| Spot low stock | Admin periodically sorts the product list by stock | **Automatic**: `is_low_stock` is set in the same `UPDATE` that decrements stock; inventory alert email; audit row; dashboard card and filter | `inventory.repository.js`, dashboard |
| Record who did what | Nothing, or a spreadsheet | **Automatic**: `order_status_history` for every change, `audit_logs` for every admin action | `audit.service.js` |
| Ship / deliver many orders | One order at a time | **Bulk**: select orders and change their status in one action, with per-order success/failure report | `POST /api/admin/orders/bulk-status` |
| Load many products / stock levels | One product at a time | **Bulk**: CSV import upserts by SKU, reports bad rows by line number | `POST /api/admin/products/import` |
| Customer cancels an unpaid order | Customer emails support; admin cancels and restocks | **Self-service**: customer cancels while PENDING; restock is automatic | `POST /api/orders/:id/cancel` |

## Step counts for three common admin tasks

### Task 1: Handle one new paid order (2.5 lines)

| # | Before (manual) | Steps |
|---|---|---:|
| 1 | Open Orders, filter by PENDING | 2 |
| 2 | Open the order | 1 |
| 3 | Check the payment in the payment dashboard | 1 |
| 4 | Change status to CONFIRMED and save | 2 |
| 5 | For each line: open product, edit stock, save (3 x 2.5) | 7.5 |
| 6 | Email the customer: copy address, write, send | 3 |
| | **Total** | **16.5** |

**After: 0 steps.** Payment confirms the order, stock was already decremented at checkout,
and the confirmation email is sent automatically. The admin only acts on exceptions.

### Task 2: Cancel a paid order at the customer's request (2.5 lines)

| # | Before (manual) | Steps |
|---|---|---:|
| 1 | Find and open the order | 2 |
| 2 | Change status to CANCELLED and save | 2 |
| 3 | Restock each line: open product, edit stock, save (3 x 2.5) | 7.5 |
| 4 | Refund in the payment dashboard (find payment, refund) | 2 |
| 5 | Email the customer | 3 |
| | **Total** | **16.5** |

| # | After (this app) | Steps |
|---|---|---:|
| 1 | Admin, then Orders, then type the order number, then Filter | 3 |
| 2 | Open the order | 1 |
| 3 | Click "Mark cancelled" and confirm the dialog | 2 |
| | **Total** (restock, refund, history, audit and email are automatic) | **6** |

If the order is still **unpaid (PENDING)**, the customer cancels it from "My orders":
**0 admin steps**.

### Task 3: Mark today's 20 confirmed orders as shipped

| # | Before (manual, per order x 20) | Steps |
|---|---|---:|
| 1 | Open the order | 1 |
| 2 | Change status to SHIPPED and save | 2 |
| 3 | Email the customer | 3 |
| | Per order 6, plus 2 to filter the list once: **6 x 20 + 2** | **122** |

| # | After (this app) | Steps |
|---|---|---:|
| 1 | Orders, then Status = CONFIRMED, then Filter | 3 |
| 2 | "Select all on page" checkbox | 1 |
| 3 | Target status (SHIPPED is the default), "Apply to selected", confirm | 2 |
| | **Total** (status emails are automatic) | **6** |

The bulk count stays at 6 for up to 25 orders (one page) and grows by about 3 per extra page,
so it doesn't grow with the number of orders the way the manual process does.

## Summary

| Task | Before (steps) | After (steps) | Reduction |
|---|---:|---:|---:|
| Handle a new paid order | 16.5 | 0 | 100% |
| Cancel a paid order | 16.5 | 6 | 64% |
| Ship 20 orders | 122 | 6 | 95% |

The important part isn't the exact counts, it's which steps disappeared: stock changes,
refunds and emails are no longer things a person can forget or get wrong, because they
happen inside the same database transaction (or right after it) as the status change.

## Measuring it on real data

The automations leave a trail, so you can count them instead of estimating:

```sql
-- Orders confirmed automatically (no human actor) vs by an admin
SELECT IF(changed_by_id IS NULL, 'automatic', 'admin') AS who, COUNT(*)
FROM order_status_history
WHERE to_status = 'CONFIRMED'
GROUP BY who;

-- Orders moved by bulk updates
SELECT COUNT(*) FROM audit_logs
WHERE action = 'ORDER_STATUS_CHANGED' AND JSON_EXTRACT(changes, '$.note') = 'Bulk update';

-- Automatic restocks: cancelled orders and the units returned to stock
SELECT COUNT(DISTINCT o.id) AS cancelled_orders, SUM(oi.quantity) AS units_restocked
FROM orders o JOIN order_items oi ON oi.order_id = o.id
WHERE o.status = 'CANCELLED';

-- Low-stock flags raised automatically
SELECT COUNT(*) FROM audit_logs WHERE action = 'PRODUCT_LOW_STOCK';
```

Multiply each count by the manual steps in the tables above to estimate the steps
avoided over any period.
