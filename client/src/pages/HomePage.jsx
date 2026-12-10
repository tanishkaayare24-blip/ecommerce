import { Link } from 'react-router-dom';
import { productsApi } from '../api/products';
import { useAsync } from '../hooks/useAsync';
import ProductCard from '../components/ProductCard';
import { ErrorState, PageLoader } from '../components/ui';
import { useCart } from '../context/CartContext';

export default function HomePage() {
  const { addItem } = useCart();
  const categories = useAsync(() => productsApi.categories(), []);
  const newest = useAsync(() => productsApi.list({ sort: 'newest', pageSize: 8 }), []);
  const popular = useAsync(() => productsApi.list({ sort: 'popularity', pageSize: 4 }), []);

  return (
    <div className="space-y-12">
      <section className="rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 px-6 py-14 text-white sm:px-12">
        <h1 className="max-w-xl text-3xl font-extrabold sm:text-5xl">Everything you need, delivered fast.</h1>
        <p className="mt-4 max-w-lg text-brand-100">5,000 products across 20 categories, with real-time stock and server-side pricing.</p>
        <Link to="/products" className="btn mt-8 bg-white text-brand-700 hover:bg-brand-50">
          Start shopping
        </Link>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-bold">Shop by category</h2>
        {categories.loading ? (
          <PageLoader />
        ) : categories.error ? (
          <ErrorState message={categories.error} onRetry={categories.reload} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
            {categories.data.map((c) => (
              <Link key={c.id} to={`/products?category=${c.slug}`} className="card p-4 transition hover:border-brand-500 hover:shadow">
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-slate-500">{c.productCount} products</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <ProductStrip title="Best sellers" state={popular} onAdd={addItem} link="/products?sort=popularity" />
      <ProductStrip title="New arrivals" state={newest} onAdd={addItem} link="/products?sort=newest" />
    </div>
  );
}

function ProductStrip({ title, state, onAdd, link }) {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between">
        <h2 className="text-xl font-bold">{title}</h2>
        <Link to={link} className="text-sm font-medium text-brand-600 hover:underline">
          View all
        </Link>
      </div>
      {state.loading ? (
        <PageLoader />
      ) : state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {state.data.map((p) => (
            <ProductCard key={p.id} product={p} onAddToCart={(prod) => onAdd(prod, 1)} />
          ))}
        </div>
      )}
    </section>
  );
}
