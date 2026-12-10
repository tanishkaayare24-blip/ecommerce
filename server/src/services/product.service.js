const productRepository = require('../repositories/product.repository');
const categoryRepository = require('../repositories/category.repository');
const ApiError = require('../utils/ApiError');
const { toProductSummary, toProductDetail, toCategory, pageMeta } = require('../utils/mappers');

const productService = {
  async search(params) {
    let categoryId;
    if (params.category) {
      const category = await categoryRepository.findByIdOrSlug(params.category);
      if (!category) return { items: [], meta: pageMeta({ ...params, total: 0 }) };
      categoryId = category.id;
    }
    const { items, total } = await productRepository.search({ ...params, categoryId });
    return { items: items.map(toProductSummary), meta: pageMeta({ ...params, total }) };
  },

  async getById(id, { includeInactive = false } = {}) {
    const product = await productRepository.findById(id);
    if (!product || (!product.isActive && !includeInactive)) throw ApiError.notFound('Product not found');
    const related = await productRepository.findRelated(product.categoryId, product.id);
    return { ...toProductDetail(product), related: related.map(toProductSummary) };
  },

  async listCategories() {
    const categories = await categoryRepository.listWithCounts();
    return categories.map(toCategory);
  },
};

module.exports = productService;
