import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth, ADMIN_ROLES } from '../context/AuthContext';
import { getErrorMessage, getFieldErrors } from '../api/client';
import { Field, Spinner } from '../components/ui';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      const fallback = ADMIN_ROLES.includes(user.role) ? '/admin' : '/';
      navigate(location.state?.from?.pathname || fallback, { replace: true });
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto mt-10 max-w-md">
      <div className="card p-8">
        <h1 className="text-2xl font-bold">Log in</h1>
        <p className="mt-1 text-sm text-slate-600">
          No account?{' '}
          <Link to="/register" className="font-medium text-brand-600 hover:underline">
            Create one
          </Link>
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          <Field id="email" name="email" type="email" label="Email" autoComplete="email" value={form.email} onChange={onChange} error={errors.email} required />
          <Field id="password" name="password" type="password" label="Password" autoComplete="current-password" value={form.password} onChange={onChange} error={errors.password} required />
          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting && <Spinner className="h-4 w-4 text-white" />}
            Log in
          </button>
        </form>
        <div className="mt-6 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold">Demo accounts</p>
          <p>customer1@shop.dev / Customer123!</p>
          <p>admin@shop.dev / Admin123! &middot; superadmin@shop.dev / Admin123!</p>
        </div>
      </div>
    </div>
  );
}
