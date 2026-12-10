import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { PageLoader } from './ui';
import { useAuth } from '../context/AuthContext';

const links = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/audit', label: 'Audit log' },
];

export default function AdminLayout() {
  const { user } = useAuth();
  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <aside>
        <div className="mb-3 hidden px-3 text-xs font-semibold uppercase tracking-wide text-slate-500 lg:block">
          Admin &middot; {user?.role.replace('_', ' ')}
        </div>
        <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Admin">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-white'}`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <section className="min-w-0">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </section>
    </div>
  );
}
