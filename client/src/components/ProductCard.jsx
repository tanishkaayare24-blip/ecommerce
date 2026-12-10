import { Link } from 'react-router-dom';
import { formatMoney } from './ui';

export const PLACEHOLDER_IMG =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="100%" height="100%" fill="%23e2e8f0"/></svg>';

export default function ProductCard({ product, onAddToCart }) {
  return (
    <div className="card group flex flex-col overflow-hidden">
      <Link to={`/products/${product.id}`} className="block aspect-square overflow-hidden bg-slate-100">
        <img
          src={product.imageUrl || PLACEHOLDER_IMG}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition group-hover:scale-105"
          onError={(e) => {
            e.currentTarget.src = PLACEHOLDER_IMG;
          }}
        />
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs uppercase tracking-wide text-slate-500">{product.category?.name}</p>
        <Link to={`/products/${product.id}`} className="mt-1 line-clamp-2 font-medium hover:text-brand-700">
          {product.name}
        </Link>
        <div className="mt-auto flex items-center justify-between pt-3">
          <span className="text-lg font-bold">{formatMoney(product.price)}</span>
          {product.inStock ? (
            product.isLowStock && <span className="text-xs font-medium text-amber-600">Only {product.stockQuantity} left</span>
          ) : (
            <span className="text-xs font-medium text-red-600">Out of stock</span>
          )}
        </div>
        {onAddToCart && (
          <button type="button" className="btn-primary mt-3 w-full" disabled={!product.inStock} onClick={() => onAddToCart(product)}>
            Add to cart
          </button>
        )}
      </div>
    </div>
  );
}
