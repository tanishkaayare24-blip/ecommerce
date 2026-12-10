import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { productsApi } from '../api/products';
import { useAsync } from '../hooks/useAsync';
import ProductCard, { PLACEHOLDER_IMG } from '../components/ProductCard';
import { ErrorState, PageLoader, formatMoney } from '../components/ui';
import { useCart } from '../context/CartContext';

export default function ProductDetailPage() {
  const { id } = useParams();
  const { addItem } = useCart();
  const { data: product, loading, error, reload } = useAsync(() => productsApi.get(id), [id]);
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);

  if (loading) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const images = product.images.length ? product.images : [{ id: 0, url: PLACEHOLDER_IMG, altText: product.name }];
  const maxQty = Math.min(product.stockQuantity, 99);

  async function handleAdd() {
    setAdding(true);
    try {
      await addItem(product, qty);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-12">
      <nav className="text-sm text-slate-500">
        <Link to="/products" className="hover:underline">
          Products
        </Link>{' '}
        /{' '}
        <Link to={`/products?category=${product.category.slug}`} className="hover:underline">
          {product.category.name}
        </Link>
      </nav>

      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <div className="card aspect-square overflow-hidden">
            <img src={images[activeImage]?.url} alt={images[activeImage]?.altText || product.name} className="h-full w-full object-cover" />
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2">
              {images.map((img, i) => (
                <button
                  type="button"
                  key={img.id}
                  onClick={() => setActiveImage(i)}
                  className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${i === activeImage ? 'border-brand-600' : 'border-transparent'}`}
                  aria-label={`Show image ${i + 1}`}
                >
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="text-sm uppercase tracking-wide text-slate-500">{product.category.name}</p>
          <h1 className="mt-1 text-3xl font-bold">{product.name}</h1>
          <p className="mt-1 text-xs text-slate-500">SKU: {product.sku}</p>
          <p className="mt-4 text-3xl font-extrabold">{formatMoney(product.price)}</p>
          <p className={`mt-2 text-sm font-medium ${product.inStock ? (product.isLowStock ? 'text-amber-600' : 'text-emerald-600') : 'text-red-600'}`}>
            {product.inStock ? (product.isLowStock ? `Only ${product.stockQuantity} left in stock` : 'In stock') : 'Out of stock'}
          </p>

          {product.inStock && (
            <div className="mt-6 flex items-center gap-3">
              <label htmlFor="qty" className="text-sm font-medium">
                Qty
              </label>
              <select id="qty" className="input w-24" value={qty} onChange={(e) => setQty(Number(e.target.value))}>
                {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <button type="button" className="btn-primary flex-1" onClick={handleAdd} disabled={adding}>
                Add to cart
              </button>
            </div>
          )}

          <div className="mt-8 border-t border-slate-200 pt-6">
            <h2 className="font-semibold">Description</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{product.description}</p>
          </div>
        </div>
      </div>

      {product.related?.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold">More in {product.category.name}</h2>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {product.related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
