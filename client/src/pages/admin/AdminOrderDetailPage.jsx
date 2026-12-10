import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { adminApi, NEXT_STATUSES } from '../../api/admin';
import { getErrorMessage } from '../../api/client';
import { useAsync } from '../../hooks/useAsync';
import OrderDetailView from '../../components/OrderDetailView';
import { ErrorState, PageLoader } from '../../components/ui';

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const { data: order, loading, error, reload, setData } = useAsync(() => adminApi.order(id), [id]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading && !order) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const next = NEXT_STATUSES[order.status].filter((s) => s !== 'CONFIRMED' || order.paymentStatus === 'PAID');

  async function change(status) {
    const warn = status === 'CANCELLED' ? ' Items will be restocked and paid orders refunded.' : '';
    if (!window.confirm(`Change ${order.orderNumber} to ${status}?${warn}`)) return;
    setBusy(true);
    try {
      setData(await adminApi.updateOrderStatus(order.id, status, note));
      setNote('');
      toast.success(`Order marked ${status}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
      reload();
    } finally {
      setBusy(false);
    }
  }

  const actions = (
    <div className="card flex flex-wrap items-end gap-3 p-4">
      {next.length === 0 ? (
        <p className="text-sm text-slate-500">This order is {order.status.toLowerCase()}. No further status changes are possible.</p>
      ) : (
        <>
          <div className="min-w-[220px] flex-1">
            <label htmlFor="status-note" className="label">
              Note (optional, saved in history)
            </label>
            <input id="status-note" className="input" placeholder="e.g. tracking number" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {next.map((s) => (
            <button key={s} type="button" className={s === 'CANCELLED' ? 'btn-danger' : 'btn-primary'} disabled={busy} onClick={() => change(s)}>
              Mark {s.toLowerCase()}
            </button>
          ))}
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <Link to="/admin/orders" className="text-sm text-brand-600 hover:underline">
        &larr; All orders
      </Link>
      <OrderDetailView order={order} actions={actions} showCustomer />
    </div>
  );
}
