const productService = require('../services/product.service');
const { ok } = require('../utils/response');

const productController = {
  async list(req, res) {
    const { items, meta } = await productService.search(req.valid.query);
    return ok(res, items, meta);
  },

  async detail(req, res) {
    return ok(res, await productService.getById(req.valid.params.id));
  },

  async categories(req, res) {
    return ok(res, await productService.listCategories());
  },
};

module.exports = productController;
