import { Link, useParams } from 'react-router-dom';
import { ordersApi } from '../api/orders';
import { useAsync } from '../hooks/useAsync';
import { ErrorState, PageLoader, StatusBadge, formatMoney } from '../components/ui';

export default function OrderSuccessPage() {
  const { id } = useParams();
  const { data: order, loading, error, reload } = useAsync(() => ordersApi.getMine(id), [id]);

  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return (
    <div className="mx-auto max-w-lg">
      <div className="card p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-600">✓</div>
        <h1 className="mt-4 text-2xl font-bold">Thank you for your order!</h1>
        <p className="mt-2 text-slate-600">
          Order <span className="font-semibold">{order.orderNumber}</span> has been placed and paid.
        </p>
        <div className="mt-4 flex items-center justify-center gap-3">
          <StatusBadge status={order.status} />
          <span className="font-semibold">{formatMoney(order.total)}</span>
        </div>
        <p className="mt-4 text-sm text-slate-500">A confirmation email is on its way (logged to the server console in this demo).</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to={`/orders/${order.id}`} className="btn-primary">
            View order
          </Link>
          <Link to="/products" className="btn-secondary">
            Continue shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
