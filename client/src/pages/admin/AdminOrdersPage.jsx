import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { adminApi } from '../../api/admin';
import { getErrorMessage } from '../../api/client';
import { useAsync } from '../../hooks/useAsync';
import { EmptyState, ErrorState, PageLoader, Pagination, StatusBadge, formatDate, formatMoney } from '../../components/ui';

const STATUSES = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const BULK_TARGETS = ['SHIPPED', 'DELIVERED', 'CANCELLED', 'CONFIRMED'];

export default function AdminOrdersPage() {
  const [params, setParams] = useSearchParams();
  const filters = {
    status: params.get('status') || '',
    from: params.get('from') || '',
    to: params.get('to') || '',
    customer: params.get('customer') || '',
    q: params.get('q') || '',
    page: Number(params.get('page')) || 1,
  };
  const [draft, setDraft] = useState(filters);
  const [selected, setSelected] = useState(new Set());
  const [bulkStatus, setBulkStatus] = useState('SHIPPED');
  const [bulkBusy, setBulkBusy] = useState(false);

  const orders = useAsync(() => adminApi.orders({ ...filters, pageSize: 25 }), [params.toString()]);

  const apply = (next) => {
    setSelected(new Set());
    const merged = { ...filters, page: '', ...next };
    setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== '' && v != null)));
  };

  const pageIds = (orders.data || []).map((o) => o.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(pageIds));

  async function runBulk() {
    if (!window.confirm(`Change ${selected.size} order(s) to ${bulkStatus}?`)) return;
    setBulkBusy(true);
    try {
      const { succeeded, failed } = await adminApi.bulkOrderStatus([...selected], bulkStatus);
      if (succeeded.length) toast.success(`${succeeded.length} order(s) updated to ${bulkStatus}`);
      if (failed.length) toast.error(`${failed.length} skipped: ${failed[0].reason}${failed.length > 1 ? ' ...' : ''}`, { duration: 6000 });
      setSelected(new Set(failed.map((f) => f.id)));
      orders.reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Orders</h1>

      <form
        className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          apply({ status: draft.status, from: draft.from, to: draft.to, customer: draft.customer.trim(), q: draft.q.trim() });
        }}
      >
        <div>
          <label className="label" htmlFor="ao-status">
            Status
          </label>
          <select id="ao-status" className="input" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ao-from">
            From
          </label>
          <input id="ao-from" type="date" className="input" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ao-to">
            To
          </label>
          <input id="ao-to" type="date" className="input" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ao-customer">
            Customer
          </label>
          <input id="ao-customer" className="input" placeholder="Name or email" value={draft.customer} onChange={(e) => setDraft({ ...draft, customer: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ao-q">
            Order #
          </label>
          <input id="ao-q" className="input" placeholder="ORD-..." value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn-primary flex-1">
            Filter
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setDraft({ status: '', from: '', to: '', customer: '', q: '', page: 1 });
              setSelected(new Set());
              setParams({});
            }}
          >
            Reset
          </button>
        </div>
      </form>

      {selected.size > 0 && (
        <div className="card sticky top-16 z-10 flex flex-wrap items-center gap-3 border-brand-500 bg-brand-50 p-3">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <select className="input w-auto" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} aria-label="Bulk target status">
            {BULK_TARGETS.map((s) => (
              <option key={s} value={s}>
                Mark as {s}
              </option>
            ))}
          </select>
          <button type="button" className="btn-primary" onClick={runBulk} disabled={bulkBusy}>
            Apply to selected
          </button>
          <button type="button" className="text-sm text-slate-600 hover:underline" onClick={() => setSelected(new Set())}>
            Clear selection
          </button>
        </div>
      )}

      {orders.loading && !orders.data ? (
        <PageLoader />
      ) : orders.error ? (
        <ErrorState message={orders.error} onRetry={orders.reload} />
      ) : orders.data.length === 0 ? (
        <EmptyState title="No orders match these filters" />
      ) : (
        <>
          <p className="text-sm text-slate-500">{orders.meta.total.toLocaleString()} orders</p>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all on page" />
                  </th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Items</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.data.map((o) => (
                  <tr key={o.id} className={selected.has(o.id) ? 'bg-brand-50' : 'hover:bg-slate-50'}>
                    <td className="px-4 py-3">
                      <input type="checkbox" checked={selected.has(o.id)} onChange={() => toggle(o.id)} aria-label={`Select ${o.orderNumber}`} />
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/admin/orders/${o.id}`} className="font-medium text-brand-700 hover:underline">
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <p>{o.customer?.name}</p>
                      <p className="text-xs text-slate-500">{o.customer?.email}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(o.createdAt)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="px-4 py-3 text-xs">{o.paymentStatus}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{o.itemCount}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">{formatMoney(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={filters.page} totalPages={orders.meta?.totalPages} onChange={(page) => apply({ page: String(page) })} />
        </>
      )}
    </div>
  );
}
