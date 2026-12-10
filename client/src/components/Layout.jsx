import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const navClass = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:text-slate-900'}`;

export function Navbar({ cartCount = 0 }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function handleLogout() {
    await logout();
    toast.success('Logged out');
    navigate('/');
  }

  const links = (
    <>
      <NavLink to="/products" className={navClass} onClick={() => setOpen(false)}>
        Shop
      </NavLink>
      {user && (
        <NavLink to="/orders" className={navClass} onClick={() => setOpen(false)}>
          My orders
        </NavLink>
      )}
      {isAdmin && (
        <NavLink to="/admin" className={navClass} onClick={() => setOpen(false)}>
          Admin
        </NavLink>
      )}
      <NavLink to="/cart" className={navClass} onClick={() => setOpen(false)}>
        Cart
        {cartCount > 0 && (
          <span className="ml-1 rounded-full bg-brand-600 px-2 py-0.5 text-xs text-white" data-testid="cart-count">
            {cartCount}
          </span>
        )}
      </NavLink>
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link to="/" className="text-xl font-extrabold tracking-tight text-brand-700">
          ShopStack
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {links}
          {user ? (
            <div className="ml-3 flex items-center gap-3 border-l border-slate-200 pl-3">
              <span className="text-sm text-slate-600">{user.name}</span>
              <button type="button" className="btn-secondary" onClick={handleLogout}>
                Log out
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn-primary ml-3">
              Log in
            </Link>
          )}
        </nav>
        <button type="button" className="btn-secondary md:hidden" aria-label="Toggle menu" onClick={() => setOpen((o) => !o)}>
          Menu
        </button>
      </div>
      {open && (
        <nav className="flex flex-col gap-1 border-t border-slate-200 px-4 py-3 md:hidden">
          {links}
          {user ? (
            <button type="button" className="btn-secondary mt-2" onClick={handleLogout}>
              Log out ({user.name})
            </button>
          ) : (
            <Link to="/login" className="btn-primary mt-2" onClick={() => setOpen(false)}>
              Log in
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}

export default function Layout({ cartCount }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar cartCount={cartCount} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        ShopStack demo store &middot; React + Express + MySQL
      </footer>
    </div>
  );
}
