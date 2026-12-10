const { calculateTotals, lineTotal } = require('../src/utils/pricing');

describe('pricing', () => {
  test('sums lines in cents (no floating point drift)', () => {
    // 0.1 + 0.2 style traps: 3 x 19.99 + 1 x 0.01
    const totals = calculateTotals([
      { unitPrice: 19.99, quantity: 3 },
      { unitPrice: 0.01, quantity: 1 },
    ]);
    expect(totals.subtotal).toBe(59.98);
    expect(totals.itemCount).toBe(4);
  });

  test('charges flat shipping under $50 and free shipping at/over $50', () => {
    expect(calculateTotals([{ unitPrice: 49.99, quantity: 1 }])).toMatchObject({ shippingFee: 4.99, total: 54.98 });
    expect(calculateTotals([{ unitPrice: 50, quantity: 1 }])).toMatchObject({ shippingFee: 0, total: 50 });
  });

  test('empty cart costs nothing', () => {
    expect(calculateTotals([])).toEqual({ itemCount: 0, subtotal: 0, shippingFee: 0, tax: 0, total: 0 });
  });

  test('lineTotal multiplies in cents', () => {
    expect(lineTotal('10.10', 3)).toBe(30.3);
    // 0.07 * 3 = 0.21000000000000002 in float math; cents math gives exactly 0.21
    expect(lineTotal('0.07', 3)).toBe(0.21);
  });
});
