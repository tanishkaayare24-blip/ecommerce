import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { adminApi } from '../../api/admin';
import { productsApi } from '../../api/products';
import { getErrorMessage, getFieldErrors } from '../../api/client';
import { useAsync } from '../../hooks/useAsync';
import Modal from '../../components/Modal';
import { PLACEHOLDER_IMG } from '../../components/ProductCard';
import { EmptyState, ErrorState, Field, PageLoader, Pagination, Spinner, formatMoney } from '../../components/ui';

const EMPTY_FORM = { sku: '', name: '', description: '', price: '', stockQuantity: '0', lowStockThreshold: '10', categoryId: '', isActive: true, imageUrls: '' };

export default function AdminProductsPage() {
  const [params, setParams] = useSearchParams();
  const filters = {
    q: params.get('q') || '',
    categoryId: params.get('categoryId') || '',
    status: params.get('status') || 'all',
    lowStock: params.get('lowStock') || '',
    page: Number(params.get('page')) || 1,
  };
  const [search, setSearch] = useState(filters.q);
  const [editing, setEditing] = useState(null); // null | 'new' | product
  const [stockFor, setStockFor] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const categories = useAsync(() => productsApi.categories(), []);
  const products = useAsync(() => adminApi.products({ ...filters, pageSize: 20 }), [params.toString()]);

  const update = (next) => {
    const merged = { ...filters, page: '', ...next };
    setParams(Object.fromEntries(Object.entries(merged).filter(([k, v]) => v !== '' && v != null && !(k === 'status' && v === 'all'))));
  };

  async function deactivate(p) {
    if (!window.confirm(`Deactivate "${p.name}"? It will be hidden from the shop and removed from carts.`)) return;
    try {
      await adminApi.deactivateProduct(p.id);
      toast.success('Product deactivated');
      products.reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Products</h1>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary" onClick={() => setImportOpen(true)}>
            Import CSV
          </button>
          <button type="button" className="btn-primary" onClick={() => setEditing('new')}>
            New product
          </button>
        </div>
      </div>

      <form
        className="card flex flex-wrap items-end gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: search.trim() });
        }}
      >
        <div className="min-w-[200px] flex-1">
          <label className="label" htmlFor="ap-q">
            Search name or SKU
          </label>
          <input id="ap-q" className="input" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ap-cat">
            Category
          </label>
          <select id="ap-cat" className="input" value={filters.categoryId} onChange={(e) => update({ categoryId: e.target.value })}>
            <option value="">All</option>
            {(categories.data || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ap-status">
            Status
          </label>
          <select id="ap-status" className="input" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={filters.lowStock === 'true'} onChange={(e) => update({ lowStock: e.target.checked ? 'true' : '' })} />
          Low stock only
        </label>
        <button type="submit" className="btn-secondary">
          Search
        </button>
      </form>

      {products.loading && !products.data ? (
        <PageLoader />
      ) : products.error ? (
        <ErrorState message={products.error} onRetry={products.reload} />
      ) : products.data.length === 0 ? (
        <EmptyState title="No products match these filters" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.data.map((p) => (
                <tr key={p.id} className={p.isActive ? '' : 'bg-slate-50 text-slate-500'}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img src={p.imageUrl || PLACEHOLDER_IMG} alt="" className="h-10 w-10 rounded bg-slate-100 object-cover" />
                      <div>
                        <p className="font-medium">{p.name}</p>
                        <p className="font-mono text-xs text-slate-500">{p.sku}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">{p.category?.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatMoney(p.price)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <button type="button" className={`rounded px-2 py-1 hover:bg-slate-100 ${p.isLowStock ? 'font-semibold text-amber-700' : ''}`} onClick={() => setStockFor(p)} title="Adjust stock">
                      {p.stockQuantity}
                      {p.isLowStock && ' ⚠'}
                    </button>
                  </td>
                  <td className="px-4 py-3">{p.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="space-x-3 whitespace-nowrap px-4 py-3 text-right">
                    <button type="button" className="text-brand-600 hover:underline" onClick={() => setEditing(p)}>
                      Edit
                    </button>
                    {p.isActive && (
                      <button type="button" className="text-red-600 hover:underline" onClick={() => deactivate(p)}>
                        Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={filters.page} totalPages={products.meta?.totalPages} onChange={(page) => update({ page: String(page) })} />

      {editing && (
        <ProductFormModal
          productId={editing === 'new' ? null : editing.id}
          categories={categories.data || []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            products.reload();
          }}
        />
      )}
      {stockFor && (
        <StockModal
          product={stockFor}
          onClose={() => setStockFor(null)}
          onSaved={() => {
            setStockFor(null);
            products.reload();
          }}
        />
      )}
      {importOpen && <ImportModal onClose={() => setImportOpen(false)} onDone={products.reload} />}
    </div>
  );
}

function ProductFormModal({ productId, categories, onClose, onSaved }) {
  const existing = useAsync(() => (productId ? adminApi.product(productId) : Promise.resolve(null)), [productId]);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  if (!form && !existing.loading) {
    const p = existing.data;
    setForm(
      p
        ? {
            sku: p.sku, name: p.name, description: p.description, price: String(p.price), stockQuantity: String(p.stockQuantity),
            lowStockThreshold: String(p.lowStockThreshold), categoryId: String(p.category.id), isActive: p.isActive,
            imageUrls: p.images.map((i) => i.url).join('\n'),
          }
        : { ...EMPTY_FORM, categoryId: String(categories[0]?.id || '') },
    );
  }

  const set = (e) => setForm({ ...form, [e.target.name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const body = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      stockQuantity: Number(form.stockQuantity),
      lowStockThreshold: Number(form.lowStockThreshold),
      categoryId: Number(form.categoryId),
      isActive: form.isActive,
      imageUrls: form.imageUrls.split(/\s+/).filter(Boolean),
    };
    try {
      if (productId) await adminApi.updateProduct(productId, body);
      else await adminApi.createProduct(body);
      toast.success(productId ? 'Product updated' : 'Product created');
      onSaved();
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={productId ? 'Edit product' : 'New product'} onClose={onClose} wide>
      {!form ? (
        <PageLoader />
      ) : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Field id="pf-sku" name="sku" label="SKU" value={form.sku} onChange={set} error={errors.sku} />
          <Field id="pf-name" name="name" label="Name" value={form.name} onChange={set} error={errors.name} />
          <div className="sm:col-span-2">
            <label htmlFor="pf-desc" className="label">
              Description
            </label>
            <textarea id="pf-desc" name="description" rows={3} className="input" value={form.description} onChange={set} />
            {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description}</p>}
          </div>
          <Field id="pf-price" name="price" type="number" step="0.01" min="0" label="Price (USD)" value={form.price} onChange={set} error={errors.price} />
          <div>
            <label htmlFor="pf-cat" className="label">
              Category
            </label>
            <select id="pf-cat" name="categoryId" className="input" value={form.categoryId} onChange={set}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <Field id="pf-stock" name="stockQuantity" type="number" min="0" label="Stock quantity" value={form.stockQuantity} onChange={set} error={errors.stockQuantity} />
          <Field id="pf-thr" name="lowStockThreshold" type="number" min="0" label="Low-stock threshold" value={form.lowStockThreshold} onChange={set} error={errors.lowStockThreshold} />
          <div className="sm:col-span-2">
            <label htmlFor="pf-img" className="label">
              Image URLs (one per line)
            </label>
            <textarea id="pf-img" name="imageUrls" rows={2} className="input font-mono text-xs" value={form.imageUrls} onChange={set} placeholder="https://..." />
            {Object.entries(errors)
              .filter(([k]) => k.startsWith('imageUrls'))
              .map(([k, v]) => (
                <p key={k} className="mt-1 text-xs text-red-600">
                  {v}
                </p>
              ))}
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="isActive" checked={form.isActive} onChange={set} /> Active (visible in shop)
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving && <Spinner className="h-4 w-4 text-white" />}
              Save
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function StockModal({ product, onClose, onSaved }) {
  const [mode, setMode] = useState('delta');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const n = Number(value);
      await adminApi.adjustStock(product.id, { ...(mode === 'delta' ? { delta: n } : { stockQuantity: n }), reason: reason || undefined });
      toast.success('Stock updated');
      onSaved();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Adjust stock: ${product.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Current stock: <strong>{product.stockQuantity}</strong>
        </p>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={mode === 'delta'} onChange={() => setMode('delta')} /> Add / remove
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={mode === 'set'} onChange={() => setMode('set')} /> Set exact quantity
          </label>
        </div>
        <Field id="stock-value" type="number" label={mode === 'delta' ? 'Change (e.g. 50 or -3)' : 'New quantity'} value={value} onChange={(e) => setValue(e.target.value)} required />
        <Field id="stock-reason" label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Delivery received, damaged, recount..." />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving || value === ''}>
            Update stock
          </button>
        </div>
      </form>
    </Modal>
  );
}

const SAMPLE_CSV = `sku,name,description,price,stock_quantity,category,image_url,is_active,low_stock_threshold
DEMO-001,Demo Lamp,A lovely lamp,29.99,40,home-and-kitchen,https://picsum.photos/seed/demo1/600/600,true,5
SKU-000001,Updated name for an existing SKU,New description,19.99,100,electronics,,true,`;

function ImportModal({ onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const res = await adminApi.importProducts(file);
      setResult(res);
      toast.success(`Imported: ${res.created} created, ${res.updated} updated`);
      onDone();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const sampleHref = `data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`;

  return (
    <Modal title="Bulk import products (CSV)" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Rows are matched by <strong>SKU</strong>: existing products are updated, new SKUs are created. Invalid rows are skipped and listed below.{' '}
          <a href={sampleHref} download="products-sample.csv" className="text-brand-600 hover:underline">
            Download a sample file
          </a>
          .
        </p>
        <input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files[0] || null)} className="block text-sm" aria-label="CSV file" />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
          <button type="submit" className="btn-primary" disabled={!file || busy}>
            {busy && <Spinner className="h-4 w-4 text-white" />}
            Import
          </button>
        </div>
      </form>
      {result && (
        <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm">
          <p>
            <strong>{result.totalRows}</strong> rows &middot; {result.created} created &middot; {result.updated} updated &middot;{' '}
            <span className={result.rejected ? 'text-red-700' : ''}>{result.rejected} rejected</span>
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs text-red-700">
              {result.errors.map((e) => (
                <li key={e.line}>
                  Line {e.line} ({e.sku || 'no SKU'}): {e.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
