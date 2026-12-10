import { useState } from 'react';
import toast from 'react-hot-toast';
import { adminApi } from '../../api/admin';
import { getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorState, PageLoader, Pagination, formatDate } from '../../components/ui';

const ROLES = ['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'];

export default function AdminUsersPage() {
  const { user: me, isSuperAdmin } = useAuth();
  const [filters, setFilters] = useState({ search: '', role: '', page: 1 });
  const [search, setSearch] = useState('');
  const users = useAsync(() => adminApi.users({ ...filters, pageSize: 20 }), [filters]);

  async function changeRole(u, role) {
    if (!window.confirm(`Change ${u.email} from ${u.role} to ${role}? They will be signed out.`)) return;
    try {
      const updated = await adminApi.changeRole(u.id, role);
      users.setData(users.data.map((x) => (x.id === u.id ? { ...x, role: updated.role } : x)));
      toast.success('Role updated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Users</h1>
      {!isSuperAdmin && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Only a SUPER_ADMIN can change roles. You have read-only access.</p>}
      <form
        className="card flex flex-wrap items-end gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...filters, search: search.trim(), page: 1 });
        }}
      >
        <div className="min-w-[220px] flex-1">
          <label className="label" htmlFor="au-search">
            Search name or email
          </label>
          <input id="au-search" className="input" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="au-role">
            Role
          </label>
          <select id="au-role" className="input" value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value, page: 1 })}>
            <option value="">All</option>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-secondary">
          Search
        </button>
      </form>

      {users.loading && !users.data ? (
        <PageLoader />
      ) : users.error ? (
        <ErrorState message={users.error} onRetry={users.reload} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.data.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">{formatDate(u.createdAt)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{u.orderCount}</td>
                  <td className="px-4 py-3">
                    {isSuperAdmin && u.id !== me.id ? (
                      <select className="input w-auto py-1" value={u.role} onChange={(e) => changeRole(u, e.target.value)} aria-label={`Role for ${u.email}`}>
                        {ROLES.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs font-semibold">{u.role}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={filters.page} totalPages={users.meta?.totalPages} onChange={(page) => setFilters({ ...filters, page })} />
    </div>
  );
}
