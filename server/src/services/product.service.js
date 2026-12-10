const productRepository = require('../repositories/product.repository');
const categoryRepository = require('../repositories/category.repository');
const ApiError = require('../utils/ApiError');
const { cache, CACHE_KEYS } = require('../lib/cache');
const { toProductSummary, toProductDetail, toCategory, pageMeta } = require('../utils/mappers');

// Short TTLs: writes made through this API invalidate immediately (see lib/cache.js);
// the TTL only bounds staleness from changes made outside it.
const CATEGORY_TTL_MS = 60_000;
const PRODUCT_TTL_MS = 30_000;

const productService = {
  async search(params) {
    let categoryId;
    if (params.category) {
      const categories = await this.listCategories();
      const value = String(params.category);
      const category = categories.find((c) => String(c.id) === value || c.slug === value);
      if (!category) return { items: [], meta: pageMeta({ ...params, total: 0 }) };
      categoryId = category.id;
    }
    const { items, total } = await productRepository.search({ ...params, categoryId });
    return { items: items.map(toProductSummary), meta: pageMeta({ ...params, total }) };
  },

  async getById(id) {
    const detail = await cache.wrap(CACHE_KEYS.product(id), PRODUCT_TTL_MS, async () => {
      const product = await productRepository.findById(id);
      if (!product || !product.isActive) return null; // cache the miss too (cheap 404s)
      const related = await productRepository.findRelated(product.categoryId, product.id);
      return { ...toProductDetail(product), related: related.map(toProductSummary) };
    });
    if (!detail) throw ApiError.notFound('Product not found');
    return detail;
  },

  listCategories() {
    return cache.wrap(CACHE_KEYS.categories, CATEGORY_TTL_MS, async () => {
      const categories = await categoryRepository.listWithCounts();
      return categories.map(toCategory);
    });
  },
};

module.exports = productService;
