import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ordersApi } from '../api/orders';
import { getErrorMessage, getFieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import PaymentFields, { DEFAULT_CARD } from '../components/PaymentFields';
import { Field, PageLoader, Spinner, formatMoney } from '../components/ui';

export function validateCard(card) {
  const errors = {};
  if (!/^\d{12,19}$/.test(card.cardNumber.replace(/[\s-]/g, ''))) errors.cardNumber = 'Card number must be 12-19 digits';
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(card.expiry)) errors.expiry = 'Use MM/YY';
  if (!/^\d{3,4}$/.test(card.cvc)) errors.cvc = 'CVC must be 3 or 4 digits';
  if (card.nameOnCard.trim().length < 2) errors.nameOnCard = 'Enter the name on the card';
  return errors;
}

const stripPrefix = (errors, prefix) =>
  Object.fromEntries(Object.entries(errors).map(([k, v]) => [k.replace(prefix, ''), v]));

export default function CheckoutPage() {
  const { user } = useAuth();
  const { cart, loading, refresh, reset } = useCart();
  const navigate = useNavigate();
  const [shipping, setShipping] = useState({ name: user?.name || '', line1: '', city: '', postcode: '', country: 'United States' });
  const [card, setCard] = useState({ ...DEFAULT_CARD, nameOnCard: user?.name || '' });
  const [errors, setErrors] = useState({ shipping: {}, card: {} });
  const [step, setStep] = useState(null); // null | 'placing' | 'paying'

  if (loading) return <PageLoader />;
  if (!cart.items.length && !step) return <Navigate to="/cart" replace />;

  const setShip = (e) => setShipping({ ...shipping, [e.target.name]: e.target.value });

  async function placeOrder(e) {
    e.preventDefault();
    setErrors({ shipping: {}, card: {} });

    // Validate the mock card up front so we don't create an order we can't pay for.
    const cardErrors = validateCard(card);
    if (Object.keys(cardErrors).length) {
      setErrors({ shipping: {}, card: cardErrors });
      toast.error('Please check your payment details');
      return;
    }

    // 1. Create the order (stock reserved inside a DB transaction)
    setStep('placing');
    let order;
    try {
      order = await ordersApi.checkout(shipping);
    } catch (err) {
      setStep(null);
      const code = err.response?.data?.error?.code;
      if (code === 'INSUFFICIENT_STOCK') {
        const details = err.response.data.error.details || [];
        details.forEach((d) => toast.error(`${d.name}: only ${d.available} available`));
        await refresh();
        navigate('/cart');
        return;
      }
      setErrors({ shipping: stripPrefix(getFieldErrors(err), 'shipping.'), card: {} });
      toast.error(getErrorMessage(err));
      return;
    }

    // 2. Pay (mock). Success auto-confirms the order on the server.
    setStep('paying');
    reset();
    try {
      await ordersApi.pay(order.id, card);
      navigate(`/orders/${order.id}/success`, { replace: true });
    } catch (err) {
      toast.error(`Order placed, but payment failed: ${getErrorMessage(err)}`);
      navigate(`/orders/${order.id}`, { replace: true });
    }
  }

  const { summary } = cart;

  return (
    <form onSubmit={placeOrder} className="grid gap-6 lg:grid-cols-[1fr_360px]" noValidate>
      <div className="space-y-6">
        <section className="card space-y-4 p-6">
          <h2 className="text-lg font-semibold">Shipping address</h2>
          <Field id="name" name="name" label="Full name" value={shipping.name} onChange={setShip} error={errors.shipping.name} />
          <Field id="line1" name="line1" label="Address" autoComplete="address-line1" value={shipping.line1} onChange={setShip} error={errors.shipping.line1} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="city" name="city" label="City" value={shipping.city} onChange={setShip} error={errors.shipping.city} />
            <Field id="postcode" name="postcode" label="Postcode" value={shipping.postcode} onChange={setShip} error={errors.shipping.postcode} />
            <Field id="country" name="country" label="Country" value={shipping.country} onChange={setShip} error={errors.shipping.country} />
          </div>
        </section>
        <section className="card p-6">
          <h2 className="mb-4 text-lg font-semibold">Payment</h2>
          <PaymentFields card={card} onChange={setCard} errors={errors.card} />
        </section>
      </div>

      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-20">
        <h2 className="text-lg font-semibold">Your order</h2>
        <ul className="max-h-64 space-y-2 overflow-auto text-sm">
          {cart.items.map((i) => (
            <li key={i.productId} className="flex justify-between gap-2">
              <span className="line-clamp-1">
                {i.quantity} &times; {i.name}
              </span>
              <span>{formatMoney(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-slate-200 pt-3 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatMoney(summary.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>Shipping</span>
            <span>{summary.shippingFee ? formatMoney(summary.shippingFee) : 'Free'}</span>
          </div>
          <div className="flex justify-between pt-2 text-base font-bold">
            <span>Total</span>
            <span>{formatMoney(summary.total)}</span>
          </div>
        </div>
        <button type="submit" className="btn-primary w-full" disabled={!!step || !cart.canCheckout}>
          {step && <Spinner className="h-4 w-4 text-white" />}
          {step === 'placing' ? 'Placing order...' : step === 'paying' ? 'Processing payment...' : `Pay ${formatMoney(summary.total)}`}
        </button>
        <Link to="/cart" className="block text-center text-sm text-slate-500 hover:underline">
          Back to cart
        </Link>
      </aside>
    </form>
  );
}
