import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { EmptyState, PageLoader, formatMoney } from '../components/ui';
import { PLACEHOLDER_IMG } from '../components/ProductCard';

const ISSUE_TEXT = {
  UNAVAILABLE: 'No longer available. Please remove it.',
  OUT_OF_STOCK: 'Out of stock. Please remove it.',
  INSUFFICIENT_STOCK: 'Not enough stock for this quantity.',
};

export default function CartPage() {
  const { cart, loading, updateQuantity, removeItem, clear } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (loading) return <PageLoader label="Loading cart..." />;

  if (!cart.items.length) {
    return (
      <EmptyState title="Your cart is empty">
        <Link to="/products" className="btn-primary">
          Browse products
        </Link>
      </EmptyState>
    );
  }

  const { summary } = cart;

  function goToCheckout() {
    if (isAuthenticated) navigate('/checkout');
    else navigate('/login', { state: { from: { pathname: '/checkout' } } });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="card divide-y divide-slate-200">
        <div className="flex items-center justify-between p-4">
          <h1 className="text-xl font-bold">Shopping cart</h1>
          <button type="button" className="text-sm text-slate-500 hover:text-red-600" onClick={clear}>
            Clear cart
          </button>
        </div>
        {cart.items.map((item) => (
          <div key={item.productId} className="flex gap-4 p-4" data-testid="cart-line">
            <Link to={`/products/${item.productId}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
              <img src={item.imageUrl || PLACEHOLDER_IMG} alt={item.name} className="h-full w-full object-cover" />
            </Link>
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex-1">
                <Link to={`/products/${item.productId}`} className="font-medium hover:text-brand-700">
                  {item.name}
                </Link>
                <p className="text-sm text-slate-500">{formatMoney(item.unitPrice)} each</p>
                {item.issue && <p className="mt-1 text-xs font-medium text-red-600">{ISSUE_TEXT[item.issue]}</p>}
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center rounded-lg border border-slate-300">
                  <button type="button" className="px-3 py-1 disabled:opacity-40" aria-label={`Decrease ${item.name}`} disabled={item.quantity <= 1} onClick={() => updateQuantity(item.productId, item.quantity - 1)}>
                    &minus;
                  </button>
                  <span className="w-8 text-center text-sm" aria-label="Quantity">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    className="px-3 py-1 disabled:opacity-40"
                    aria-label={`Increase ${item.name}`}
                    disabled={item.quantity >= Math.min(99, item.stockQuantity)}
                    onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                  >
                    +
                  </button>
                </div>
                <span className="w-24 text-right font-semibold">{formatMoney(item.lineTotal)}</span>
                <button type="button" className="text-sm text-slate-500 hover:text-red-600" onClick={() => removeItem(item.productId)}>
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </section>

      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-20">
        <h2 className="text-lg font-semibold">Order summary</h2>
        <SummaryRow label={`Subtotal (${summary.itemCount} items)`} value={formatMoney(summary.subtotal)} />
        <SummaryRow label="Shipping" value={summary.shippingFee === 0 ? 'Free' : formatMoney(summary.shippingFee)} />
        {summary.shippingFee > 0 && <p className="text-xs text-slate-500">Free shipping on orders of $50 or more.</p>}
        <div className="border-t border-slate-200 pt-3">
          <SummaryRow label="Total" value={formatMoney(summary.total)} bold />
        </div>
        <button type="button" className="btn-primary w-full" disabled={!cart.canCheckout} onClick={goToCheckout}>
          {isAuthenticated ? 'Proceed to checkout' : 'Log in to check out'}
        </button>
        {!cart.canCheckout && <p className="text-xs text-red-600">Fix the highlighted items before checking out.</p>}
      </aside>
    </div>
  );
}

function SummaryRow({ label, value, bold }) {
  return (
    <div className={`flex justify-between text-sm ${bold ? 'text-base font-bold' : ''}`}>
      <span>{label}</span>
      <span data-testid={bold ? 'cart-total' : undefined}>{value}</span>
    </div>
  );
}
