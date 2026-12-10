/**
 * All money math happens in integer cents on the server. Client-sent prices are never used.
 *
 * Rules (kept simple and documented in the README):
 *  - Shipping: free when subtotal >= $50.00, otherwise a flat $4.99
 *  - Tax: 0% (no tax engine in this demo; the column exists for a real implementation)
 */
const FREE_SHIPPING_THRESHOLD_CENTS = 5000;
const FLAT_SHIPPING_CENTS = 499;
const TAX_RATE = 0;

const toCents = (value) => Math.round(Number(value) * 100);
const fromCents = (cents) => Math.round(cents) / 100;

function calculateTotals(lines) {
  const subtotalCents = lines.reduce((sum, l) => sum + toCents(l.unitPrice) * l.quantity, 0);
  const shippingCents =
    subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : FLAT_SHIPPING_CENTS;
  const taxCents = Math.round(subtotalCents * TAX_RATE);
  return {
    itemCount: lines.reduce((sum, l) => sum + l.quantity, 0),
    subtotal: fromCents(subtotalCents),
    shippingFee: fromCents(shippingCents),
    tax: fromCents(taxCents),
    total: fromCents(subtotalCents + shippingCents + taxCents),
  };
}

function lineTotal(unitPrice, quantity) {
  return fromCents(toCents(unitPrice) * quantity);
}

module.exports = {
  calculateTotals,
  lineTotal,
  toCents,
  fromCents,
  FREE_SHIPPING_THRESHOLD_CENTS,
  FLAT_SHIPPING_CENTS,
};
