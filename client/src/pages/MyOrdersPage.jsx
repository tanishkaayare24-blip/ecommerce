import { Link, useSearchParams } from 'react-router-dom';
import { ordersApi } from '../api/orders';
import { useAsync } from '../hooks/useAsync';
import { EmptyState, ErrorState, PageLoader, Pagination, StatusBadge, formatDate, formatMoney } from '../components/ui';

const STATUSES = ['', 'PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

export default function MyOrdersPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const status = params.get('status') || '';
  const orders = useAsync(() => ordersApi.listMine({ page, status: status || undefined }), [page, status]);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My orders</h1>
        <select className="input w-auto" value={status} aria-label="Filter by status" onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s || 'All statuses'}
            </option>
          ))}
        </select>
      </div>

      {orders.loading ? (
        <PageLoader />
      ) : orders.error ? (
        <ErrorState message={orders.error} onRetry={orders.reload} />
      ) : orders.data.length === 0 ? (
        <EmptyState title="No orders yet">
          <Link to="/products" className="btn-primary">
            Start shopping
          </Link>
        </EmptyState>
      ) : (
        <>
          <ul className="card divide-y divide-slate-200">
            {orders.data.map((o) => (
              <li key={o.id}>
                <Link to={`/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-slate-50">
                  <div>
                    <p className="font-semibold">{o.orderNumber}</p>
                    <p className="text-sm text-slate-500">
                      {formatDate(o.createdAt)} &middot; {o.itemCount} item{o.itemCount === 1 ? '' : 's'}
                      {o.firstItemName && <> &middot; {o.firstItemName}</>}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <StatusBadge status={o.status} />
                    <span className="w-24 text-right font-semibold">{formatMoney(o.total)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            totalPages={orders.meta?.totalPages}
            onChange={(p) => setParams({ ...(status ? { status } : {}), page: String(p) })}
          />
        </>
      )}
    </div>
  );
}
