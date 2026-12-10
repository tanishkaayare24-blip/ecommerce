import { Field } from './ui';

export const DEFAULT_CARD = { cardNumber: '4242 4242 4242 4242', expiry: '12/30', cvc: '123', nameOnCard: '' };

/** Mock card form. Nothing is sent to a real payment gateway. */
export default function PaymentFields({ card, onChange, errors = {} }) {
  const set = (e) => onChange({ ...card, [e.target.name]: e.target.value });
  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
        Mock payment: no real charge. Use any card number; numbers ending in <strong>0002</strong> are declined.
      </div>
      <Field id="nameOnCard" name="nameOnCard" label="Name on card" value={card.nameOnCard} onChange={set} error={errors.nameOnCard} />
      <Field id="cardNumber" name="cardNumber" label="Card number" inputMode="numeric" autoComplete="cc-number" value={card.cardNumber} onChange={set} error={errors.cardNumber} />
      <div className="grid grid-cols-2 gap-3">
        <Field id="expiry" name="expiry" label="Expiry (MM/YY)" placeholder="12/30" value={card.expiry} onChange={set} error={errors.expiry} />
        <Field id="cvc" name="cvc" label="CVC" inputMode="numeric" value={card.cvc} onChange={set} error={errors.cvc} />
      </div>
    </div>
  );
}
