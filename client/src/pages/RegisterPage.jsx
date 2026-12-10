import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage, getFieldErrors } from '../api/client';
import { Field, Spinner } from '../components/ui';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      await register(form);
      toast.success('Account created!');
      navigate('/', { replace: true });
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
        <h1 className="text-2xl font-bold">Create account</h1>
        <p className="mt-1 text-sm text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Log in
          </Link>
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          <Field id="name" name="name" label="Full name" autoComplete="name" value={form.name} onChange={onChange} error={errors.name} required />
          <Field id="email" name="email" type="email" label="Email" autoComplete="email" value={form.email} onChange={onChange} error={errors.email} required />
          <Field
            id="password"
            name="password"
            type="password"
            label="Password"
            autoComplete="new-password"
            value={form.password}
            onChange={onChange}
            error={errors.password}
            required
          />
          <p className="text-xs text-slate-500">At least 8 characters, including a letter and a number.</p>
          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting && <Spinner className="h-4 w-4 text-white" />}
            Create account
          </button>
        </form>
      </div>
    </div>
  );
}
