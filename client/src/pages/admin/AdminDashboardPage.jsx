import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { adminApi } from '../../api/admin';
import { useAsync } from '../../hooks/useAsync';
import { ErrorState, PageLoader, formatMoney } from '../../components/ui';

// Chart tokens: one brand hue per single-series chart, recessive grid/axes, text in ink colors.
const SERIES = '#2a55e0';
const GRID = '#e2e8f0';
const AXIS_TEXT = '#64748b';

const shortDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const compactMoney = (v) => (v >= 1000 ? `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `$${v}`);

function KpiCard({ label, value, hint, to, tone }) {
  const body = (
    <div className="card h-full p-5 transition hover:shadow">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-bold tabular-nums ${tone === 'warn' ? 'text-amber-700' : 'text-slate-900'}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function ChartTooltip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow">
      <p className="text-slate-500">{shortDate(label)}</p>
      <p className="font-semibold text-slate-900">{format(payload[0].value)}</p>
    </div>
  );
}

const axisProps = { tick: { fill: AXIS_TEXT, fontSize: 12 }, tickLine: false, axisLine: false };

export default function AdminDashboardPage() {
  const [days, setDays] = useState(30);
  const overview = useAsync(() => adminApi.overview(), []);
  const sales = useAsync(() => adminApi.sales(days), [days]);
  const lowStock = useAsync(() => adminApi.lowStock(), []);

  if (overview.loading && !overview.data) return <PageLoader />;
  if (overview.error) return <ErrorState message={overview.error} onRetry={overview.reload} />;
  const o = overview.data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Revenue (paid, all time)" value={formatMoney(o.revenue)} hint={`${formatMoney(o.revenueLast30Days)} in the last 30 days`} />
        <KpiCard label="Orders today" value={o.ordersToday} to="/admin/orders" />
        <KpiCard label="Pending orders" value={o.pendingOrders} hint="Awaiting payment" to="/admin/orders?status=PENDING" />
        <KpiCard label="Low-stock items" value={o.lowStockItems} tone={o.lowStockItems ? 'warn' : undefined} hint="At or below threshold" to="/admin/products?lowStock=true" />
      </div>

      <div className="flex items-center justify-end gap-2" role="group" aria-label="Date range">
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" onClick={() => setDays(d)} className={d === days ? 'btn-primary' : 'btn-secondary'}>
            {d} days
          </button>
        ))}
      </div>

      {sales.error ? (
        <ErrorState message={sales.error} onRetry={sales.reload} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-slate-700">Daily revenue (paid orders)</h2>
            <div className="mt-4 h-64">
              {sales.loading && !sales.data ? (
                <PageLoader />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sales.data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={SERIES} stopOpacity={0.18} />
                        <stop offset="100%" stopColor={SERIES} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axisProps} />
                    <YAxis tickFormatter={compactMoney} width={56} {...axisProps} />
                    <Tooltip content={<ChartTooltip format={formatMoney} />} cursor={{ stroke: AXIS_TEXT, strokeDasharray: '3 3' }} />
                    <Area type="monotone" dataKey="revenue" stroke={SERIES} strokeWidth={2} fill="url(#revFill)" activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-slate-700">Paid orders per day</h2>
            <div className="mt-4 h-64">
              {sales.loading && !sales.data ? (
                <PageLoader />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sales.data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap={2}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axisProps} />
                    <YAxis allowDecimals={false} width={32} {...axisProps} />
                    <Tooltip content={<ChartTooltip format={(v) => `${v} order${v === 1 ? '' : 's'}`} />} cursor={{ fill: GRID, opacity: 0.6 }} />
                    <Bar dataKey="orders" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <h2 className="font-semibold">Low-stock products</h2>
          <Link to="/admin/products?lowStock=true" className="text-sm text-brand-600 hover:underline">
            View all
          </Link>
        </div>
        {lowStock.loading ? (
          <PageLoader />
        ) : lowStock.error ? (
          <ErrorState message={lowStock.error} onRetry={lowStock.reload} />
        ) : lowStock.data.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">All products are above their threshold.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">SKU</th>
                <th className="px-4 py-2">Product</th>
                <th className="px-4 py-2 text-right">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lowStock.data.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2 font-mono text-xs">{p.sku}</td>
                  <td className="px-4 py-2">{p.name}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    <span className={p.stockQuantity === 0 ? 'font-semibold text-red-700' : 'text-amber-700'}>{p.stockQuantity}</span>
                    <span className="text-slate-400"> / {p.lowStockThreshold}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
