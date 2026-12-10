import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { cartApi } from '../api/cart';
import { getErrorMessage } from '../api/client';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);
export const GUEST_CART_KEY = 'shopstack.guestCart';

export const EMPTY_CART = {
  items: [],
  summary: { itemCount: 0, subtotal: 0, shippingFee: 0, tax: 0, total: 0 },
  canCheckout: false,
};

function readGuestCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_CART_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((i) => i.productId > 0 && i.quantity > 0) : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items) {
  if (items.length) localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  else localStorage.removeItem(GUEST_CART_KEY);
}

/**
 * One cart API for the whole app:
 *  - logged in -> cart lives in MySQL, every change goes through the API
 *  - guest     -> {productId, quantity}[] in localStorage, priced by POST /cart/quote
 *  - on login  -> guest cart is merged into the DB cart once, then localStorage is cleared
 * Prices shown are always the server's numbers.
 */
export function CartProvider({ children }) {
  const { user, initializing } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(true);
  const loadedFor = useRef(undefined);

  const priceGuestCart = useCallback(async () => {
    const items = readGuestCart();
    if (!items.length) return EMPTY_CART;
    return cartApi.quote(items);
  }, []);

  // (Re)load whenever the logged-in user changes.
  useEffect(() => {
    if (initializing) return;
    const key = user?.id ?? null;
    if (loadedFor.current === key) return;
    loadedFor.current = key;

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        let next;
        if (user) {
          const guest = readGuestCart();
          if (guest.length) {
            next = await cartApi.merge(guest);
            writeGuestCart([]);
            next.warnings?.forEach((w) => toast(w.message, { icon: '⚠️' }));
            toast.success('Your saved cart was added to your account');
          } else {
            next = await cartApi.get();
          }
        } else {
          next = await priceGuestCart();
        }
        if (!cancelled) setCart(next);
      } catch (err) {
        if (!cancelled) toast.error(`Could not load cart: ${getErrorMessage(err)}`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, initializing, priceGuestCart]);

  const mutate = useCallback(async (serverCall, guestUpdate, successMessage) => {
    try {
      let next;
      if (user) {
        next = await serverCall();
      } else {
        writeGuestCart(guestUpdate(readGuestCart()));
        next = await priceGuestCart();
      }
      setCart(next);
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
    }
  }, [user, priceGuestCart]);

  const addItem = useCallback((product, quantity = 1) => {
    if (!user && product.stockQuantity != null) {
      const inCart = readGuestCart().find((i) => i.productId === product.id)?.quantity ?? 0;
      if (inCart + quantity > product.stockQuantity) {
        toast.error(`Only ${product.stockQuantity} of ${product.name} in stock`);
        return Promise.resolve(false);
      }
    }
    return mutate(
      () => cartApi.add(product.id, quantity),
      (items) => {
        const found = items.find((i) => i.productId === product.id);
        return found
          ? items.map((i) => (i.productId === product.id ? { ...i, quantity: i.quantity + quantity } : i))
          : [...items, { productId: product.id, quantity }];
      },
      `Added ${product.name} to cart`,
    );
  }, [user, mutate]);

  const updateQuantity = useCallback((productId, quantity) => {
    const line = cart.items.find((i) => i.productId === productId);
    if (!user && line && quantity > line.stockQuantity) {
      toast.error(`Only ${line.stockQuantity} in stock`);
      return Promise.resolve(false);
    }
    return mutate(
      () => cartApi.update(productId, quantity),
      (items) => items.map((i) => (i.productId === productId ? { ...i, quantity } : i)),
    );
  }, [user, cart.items, mutate]);

  const removeItem = useCallback((productId) => mutate(
    () => cartApi.remove(productId),
    (items) => items.filter((i) => i.productId !== productId),
    'Removed from cart',
  ), [mutate]);

  const clear = useCallback(() => mutate(() => cartApi.clear(), () => []), [mutate]);

  const refresh = useCallback(async () => {
    const next = user ? await cartApi.get() : await priceGuestCart();
    setCart(next);
    return next;
  }, [user, priceGuestCart]);

  // Called after checkout: the server already emptied the DB cart.
  const reset = useCallback(() => {
    writeGuestCart([]);
    setCart(EMPTY_CART);
  }, []);

  const value = useMemo(() => ({
    cart,
    loading,
    count: cart.items.reduce((sum, i) => sum + i.quantity, 0),
    addItem,
    updateQuantity,
    removeItem,
    clear,
    refresh,
    reset,
  }), [cart, loading, addItem, updateQuantity, removeItem, clear, refresh, reset]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
