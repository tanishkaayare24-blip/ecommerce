const cartService = require('../services/cart.service');
const { ok } = require('../utils/response');

const cartController = {
  async get(req, res) {
    return ok(res, await cartService.getCart(req.user.id));
  },
  async addItem(req, res) {
    return ok(res, await cartService.addItem(req.user.id, req.valid.body));
  },
  async updateItem(req, res) {
    return ok(res, await cartService.updateItem(req.user.id, req.valid.params.productId, req.valid.body.quantity));
  },
  async removeItem(req, res) {
    return ok(res, await cartService.removeItem(req.user.id, req.valid.params.productId));
  },
  async clear(req, res) {
    return ok(res, await cartService.clear(req.user.id));
  },
  async merge(req, res) {
    return ok(res, await cartService.merge(req.user.id, req.valid.body.items));
  },
  async quote(req, res) {
    return ok(res, await cartService.quote(req.valid.body.items));
  },
};

module.exports = cartController;
