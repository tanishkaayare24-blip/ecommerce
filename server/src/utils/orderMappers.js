const { money } = require('./mappers');

function toOrderSummary(o) {
  const items = o.items || [];
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    paymentStatus: o.paymentStatus,
    total: money(o.total),
    itemCount: o.itemCount ?? items.reduce((s, i) => s + i.quantity, 0),
    firstItemName: o.firstItemName ?? items[0]?.productName ?? null,
    customer: o.user ? { id: o.user.id, name: o.user.name, email: o.user.email } : undefined,
    createdAt: o.createdAt,
  };
}

function toOrderDetail(o) {
  return {
    ...toOrderSummary(o),
    subtotal: money(o.subtotal),
    shippingFee: money(o.shippingFee),
    tax: money(o.tax),
    paidAt: o.paidAt,
    paymentReference: o.paymentReference,
    shipping: {
      name: o.shippingName,
      line1: o.shippingLine1,
      city: o.shippingCity,
      postcode: o.shippingPostcode,
      country: o.shippingCountry,
    },
    items: (o.items || []).map((i) => ({
      id: i.id,
      productId: i.productId,
      productName: i.productName,
      sku: i.sku,
      unitPrice: money(i.unitPrice),
      quantity: i.quantity,
      lineTotal: money(i.lineTotal),
      imageUrl: i.product?.images?.[0]?.url ?? null,
    })),
    statusHistory: (o.statusHistory || []).map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      changedBy: h.changedBy ? { id: h.changedBy.id, name: h.changedBy.name, role: h.changedBy.role } : null,
      createdAt: h.createdAt,
    })),
    updatedAt: o.updatedAt,
  };
}

module.exports = { toOrderSummary, toOrderDetail };
