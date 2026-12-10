import { Link } from 'react-router-dom';
import { StatusBadge, formatDate, formatMoney } from './ui';
import { PLACEHOLDER_IMG } from './ProductCard';

/** Shared by the customer order page and the admin order page. */
export default function OrderDetailView({ order, actions, showCustomer = false }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Order {order.orderNumber}</h1>
          <p className="text-sm text-slate-500">Placed {formatDate(order.createdAt)}</p>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge status={order.status} />
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">Payment: {order.paymentStatus}</span>
        </div>
      </div>

      {actions}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="card divide-y divide-slate-200">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center gap-4 p-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                <img src={item.imageUrl || PLACEHOLDER_IMG} alt="" className="h-full w-full object-cover" />
              </div>
              <div className="flex-1">
                {item.productId ? (
                  <Link to={`/products/${item.productId}`} className="font-medium hover:text-brand-700">
                    {item.productName}
                  </Link>
                ) : (
                  <span className="font-medium">{item.productName}</span>
                )}
                <p className="text-xs text-slate-500">
                  SKU {item.sku} &middot; {item.quantity} &times; {formatMoney(item.unitPrice)}
                </p>
              </div>
              <span className="font-semibold">{formatMoney(item.lineTotal)}</span>
            </div>
          ))}
          <div className="space-y-1 p-4 text-sm">
            <Row label="Subtotal" value={formatMoney(order.subtotal)} />
            <Row label="Shipping" value={order.shippingFee ? formatMoney(order.shippingFee) : 'Free'} />
            <Row label="Total" value={formatMoney(order.total)} bold />
          </div>
        </section>

        <div className="space-y-6">
          {showCustomer && order.customer && (
            <section className="card p-4 text-sm">
              <h2 className="mb-2 font-semibold">Customer</h2>
              <p>{order.customer.name}</p>
              <p className="text-slate-500">{order.customer.email}</p>
            </section>
          )}
          <section className="card p-4 text-sm">
            <h2 className="mb-2 font-semibold">Shipping to</h2>
            <p>{order.shipping.name}</p>
            <p>{order.shipping.line1}</p>
            <p>
              {order.shipping.city}, {order.shipping.postcode}
            </p>
            <p>{order.shipping.country}</p>
          </section>
          <section className="card p-4">
            <h2 className="mb-3 text-sm font-semibold">Status history</h2>
            <ol className="relative space-y-4 border-l border-slate-200 pl-4">
              {order.statusHistory.map((h) => (
                <li key={h.id} className="text-sm">
                  <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full bg-brand-500" />
                  <p className="font-medium">{h.toStatus}</p>
                  <p className="text-xs text-slate-500">
                    {formatDate(h.createdAt)} &middot; {h.changedBy ? h.changedBy.name : 'System'}
                  </p>
                  {h.note && <p className="text-xs text-slate-600">{h.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, bold }) {
  return (
    <div className={`flex justify-between ${bold ? 'pt-1 text-base font-bold' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
