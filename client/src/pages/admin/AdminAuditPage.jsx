import { useState } from 'react';
import { adminApi } from '../../api/admin';
import { useAsync } from '../../hooks/useAsync';
import { EmptyState, ErrorState, PageLoader, Pagination, formatDate } from '../../components/ui';

const ACTIONS = [
  'ORDER_STATUS_CHANGED', 'PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_DEACTIVATED',
  'STOCK_ADJUSTED', 'PRODUCTS_IMPORTED', 'PRODUCT_LOW_STOCK', 'USER_ROLE_CHANGED',
];

function formatChanges(changes) {
  if (!changes) return '';
  return Object.entries(changes)
    .map(([k, v]) => (v && typeof v === 'object' && ('from' in v || 'to' in v) ? `${k}: ${JSON.stringify(v.from)} → ${JSON.stringify(v.to)}` : `${k}: ${JSON.stringify(v)}`))
    .join(' · ');
}

export default function AdminAuditPage() {
  const [filters, setFilters] = useState({ action: '', entityType: '', page: 1 });
  const logs = useAsync(() => adminApi.auditLogs({ ...filters, pageSize: 30 }), [filters]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Audit log</h1>
      <div className="card flex flex-wrap gap-3 p-4">
        <select className="input w-auto" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value, page: 1 })} aria-label="Action">
          <option value="">All actions</option>
          {ACTIONS.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select className="input w-auto" value={filters.entityType} onChange={(e) => setFilters({ ...filters, entityType: e.target.value, page: 1 })} aria-label="Entity">
          <option value="">All entities</option>
          <option>Order</option>
          <option>Product</option>
          <option>User</option>
        </select>
      </div>

      {logs.loading && !logs.data ? (
        <PageLoader />
      ) : logs.error ? (
        <ErrorState message={logs.error} onRetry={logs.reload} />
      ) : logs.data.length === 0 ? (
        <EmptyState title="No audit entries yet">Admin actions such as status changes and product edits appear here.</EmptyState>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Who</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Changes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.data.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3">{formatDate(l.createdAt)}</td>
                  <td className="px-4 py-3">{l.actor ? l.actor.email : <span className="italic text-slate-500">System</span>}</td>
                  <td className="px-4 py-3 font-mono text-xs">{l.action}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {l.entityType}
                    {l.entityId && ` #${l.entityId}`}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatChanges(l.changes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={filters.page} totalPages={logs.meta?.totalPages} onChange={(page) => setFilters({ ...filters, page })} />
    </div>
  );
}
