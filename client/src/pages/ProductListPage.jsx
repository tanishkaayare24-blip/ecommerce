import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { productsApi } from '../api/products';
import { useAsync } from '../hooks/useAsync';
import ProductCard from '../components/ProductCard';
import { EmptyState, ErrorState, PageLoader, Pagination } from '../components/ui';
import { useCart } from '../context/CartContext';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'popularity', label: 'Most popular' },
];

const FILTER_KEYS = ['q', 'category', 'minPrice', 'maxPrice', 'sort', 'page'];

export default function ProductListPage() {
  const { addItem } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = Object.fromEntries(FILTER_KEYS.map((k) => [k, searchParams.get(k) || '']));
  const page = Number(params.page) || 1;

  // Local state for inputs so typing doesn't fire a request per keystroke.
  const [draft, setDraft] = useState(params);
  useEffect(() => setDraft(params), [searchParams.toString()]); // eslint-disable-line react-hooks/exhaustive-deps

  const categories = useAsync(() => productsApi.categories(), []);
  const products = useAsync(() => {
    const query = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== ''));
    return productsApi.list({ ...query, pageSize: 24 });
  }, [searchParams.toString()]);

  function update(next) {
    const merged = { ...params, ...next };
    if (!('page' in next)) merged.page = '';
    setSearchParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== '' && v != null)));
  }

  function onSubmit(e) {
    e.preventDefault();
    update({ q: draft.q.trim(), minPrice: draft.minPrice, maxPrice: draft.maxPrice });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <aside>
        <form onSubmit={onSubmit} className="card space-y-4 p-4 lg:sticky lg:top-20">
          <div>
            <label htmlFor="q" className="label">
              Search
            </label>
            <input id="q" className="input" placeholder="Search products..." value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
          </div>
          <div>
            <label htmlFor="category" className="label">
              Category
            </label>
            <select id="category" className="input" value={params.category} onChange={(e) => update({ category: e.target.value })}>
              <option value="">All categories</option>
              {(categories.data || []).map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="label">Price range</span>
            <div className="flex gap-2">
              <input aria-label="Min price" type="number" min="0" className="input" placeholder="Min" value={draft.minPrice} onChange={(e) => setDraft({ ...draft, minPrice: e.target.value })} />
              <input aria-label="Max price" type="number" min="0" className="input" placeholder="Max" value={draft.maxPrice} onChange={(e) => setDraft({ ...draft, maxPrice: e.target.value })} />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary flex-1">
              Apply
            </button>
            <button type="button" className="btn-secondary" onClick={() => setSearchParams({})}>
              Reset
            </button>
          </div>
        </form>
      </aside>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            {products.meta ? `${products.meta.total.toLocaleString()} products` : ' '}
            {params.q && (
              <>
                {' '}
                for <span className="font-semibold">&ldquo;{params.q}&rdquo;</span>
              </>
            )}
          </p>
          <label className="flex items-center gap-2 text-sm">
            Sort
            <select className="input w-auto" value={params.sort || 'newest'} onChange={(e) => update({ sort: e.target.value })}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {products.loading ? (
          <PageLoader label="Loading products..." />
        ) : products.error ? (
          <ErrorState message={products.error} onRetry={products.reload} />
        ) : products.data.length === 0 ? (
          <EmptyState title="No products found">Try a different search or remove some filters.</EmptyState>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {products.data.map((p) => (
                <ProductCard key={p.id} product={p} onAddToCart={(prod) => addItem(prod, 1)} />
              ))}
            </div>
            <Pagination page={page} totalPages={products.meta?.totalPages} onChange={(p) => update({ page: String(p) })} />
          </>
        )}
      </section>
    </div>
  );
}
