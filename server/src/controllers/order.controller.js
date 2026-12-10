const orderService = require('../services/order.service');
const { ok, created } = require('../utils/response');

const orderController = {
  async checkout(req, res) {
    return created(res, await orderService.checkout(req.user.id, req.valid.body.shipping));
  },
  async pay(req, res) {
    return ok(res, await orderService.pay(req.user.id, req.valid.params.id, req.valid.body));
  },
  async cancel(req, res) {
    return ok(res, await orderService.cancelByCustomer(req.user.id, req.valid.params.id, req.ip));
  },
  async listMine(req, res) {
    const { items, meta } = await orderService.listForUser(req.user.id, req.valid.query);
    return ok(res, items, meta);
  },
  async getMine(req, res) {
    return ok(res, await orderService.getForUser(req.user.id, req.valid.params.id));
  },
};

module.exports = orderController;
