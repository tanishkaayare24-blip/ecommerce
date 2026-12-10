import { useState } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ordersApi } from '../api/orders';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';
import OrderDetailView from '../components/OrderDetailView';
import PaymentFields, { DEFAULT_CARD } from '../components/PaymentFields';
import { ErrorState, PageLoader, Spinner } from '../components/ui';

export default function OrderDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: order, loading, error, reload, setData } = useAsync(() => ordersApi.getMine(id), [id]);
  const [busy, setBusy] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [card, setCard] = useState({ ...DEFAULT_CARD, nameOnCard: user?.name || '' });

  if (loading && !order) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const canPay = order.status === 'PENDING' && order.paymentStatus !== 'PAID';
  const canCancel = order.status === 'PENDING';

  async function cancel() {
    if (!window.confirm(`Cancel order ${order.orderNumber}? Items will be returned to stock.`)) return;
    setBusy(true);
    try {
      setData(await ordersApi.cancel(order.id));
      toast.success('Order cancelled');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function pay(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setData(await ordersApi.pay(order.id, card));
      setShowPay(false);
      toast.success('Payment successful. Your order is confirmed!');
    } catch (err) {
      toast.error(getErrorMessage(err));
      reload();
    } finally {
      setBusy(false);
    }
  }

  const actions = (canPay || canCancel) && (
    <div className="card space-y-4 p-4">
      {order.paymentStatus === 'FAILED' && <p className="text-sm font-medium text-red-600">Your last payment attempt failed.</p>}
      <div className="flex flex-wrap gap-3">
        {canPay && !showPay && (
          <button type="button" className="btn-primary" onClick={() => setShowPay(true)} disabled={busy}>
            Pay now
          </button>
        )}
        {canCancel && (
          <button type="button" className="btn-danger" onClick={cancel} disabled={busy}>
            Cancel order
          </button>
        )}
      </div>
      {showPay && (
        <form onSubmit={pay} className="max-w-md space-y-4" noValidate>
          <PaymentFields card={card} onChange={setCard} />
          <div className="flex gap-3">
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4 text-white" />}
              Pay
            </button>
            <button type="button" className="btn-secondary" onClick={() => setShowPay(false)}>
              Close
            </button>
          </div>
        </form>
      )}
    </div>
  );

  return <OrderDetailView order={order} actions={actions} />;
}
