import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import toast from 'react-hot-toast';

const CartContext = createContext(null);
const STORAGE_KEY = 'shopstack.guestCart';

function readGuestCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Phase 3: guest cart only (localStorage). Server-side cart + merge on login arrive in Phase 4.
export function CartProvider({ children }) {
  const [items, setItems] = useState(readGuestCart);

  const persist = (next) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setItems(next);
  };

  const addItem = useCallback(async (product, quantity = 1) => {
    const current = readGuestCart();
    const existing = current.find((i) => i.productId === product.id);
    const next = existing
      ? current.map((i) => (i.productId === product.id ? { ...i, quantity: i.quantity + quantity } : i))
      : [...current, { productId: product.id, quantity }];
    persist(next);
    toast.success(`Added ${product.name} to cart`);
  }, []);

  const value = useMemo(
    () => ({ items, count: items.reduce((s, i) => s + i.quantity, 0), addItem }),
    [items, addItem],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
