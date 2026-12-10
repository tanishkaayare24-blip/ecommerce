const adminProductService = require('../services/adminProduct.service');
const adminOrderService = require('../services/adminOrder.service');
const adminStatsService = require('../services/adminStats.service');
const adminUserService = require('../services/adminUser.service');
const auditService = require('../services/audit.service');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/response');
const { pageMeta } = require('../utils/mappers');

const actor = (req) => ({ id: req.user.id, role: req.user.role, ip: req.ip });

const adminController = {
  // Dashboard
  async overview(req, res) {
    return ok(res, await adminStatsService.overview());
  },
  async sales(req, res) {
    return ok(res, await adminStatsService.sales(req.valid.query.days));
  },
  async lowStock(req, res) {
    return ok(res, await adminStatsService.lowStock());
  },

  // Products
  async listProducts(req, res) {
    const { items, meta } = await adminProductService.list(req.valid.query);
    return ok(res, items, meta);
  },
  async getProduct(req, res) {
    return ok(res, await adminProductService.get(req.valid.params.id));
  },
  async createProduct(req, res) {
    return created(res, await adminProductService.create(req.valid.body, actor(req)));
  },
  async updateProduct(req, res) {
    return ok(res, await adminProductService.update(req.valid.params.id, req.valid.body, actor(req)));
  },
  async adjustStock(req, res) {
    return ok(res, await adminProductService.adjustStock(req.valid.params.id, req.valid.body, actor(req)));
  },
  async deactivateProduct(req, res) {
    return ok(res, await adminProductService.deactivate(req.valid.params.id, actor(req)));
  },
  async importProducts(req, res) {
    if (!req.file) throw ApiError.badRequest('Upload a CSV file in the "file" field');
    return ok(res, await adminProductService.importCsv(req.file.buffer, actor(req)));
  },

  // Orders
  async listOrders(req, res) {
    const { items, meta } = await adminOrderService.list(req.valid.query);
    return ok(res, items, meta);
  },
  async getOrder(req, res) {
    return ok(res, await adminOrderService.get(req.valid.params.id));
  },
  async updateOrderStatus(req, res) {
    return ok(res, await adminOrderService.updateStatus(req.valid.params.id, req.valid.body, actor(req)));
  },
  async bulkOrderStatus(req, res) {
    return ok(res, await adminOrderService.bulkUpdateStatus(req.valid.body, actor(req)));
  },

  // Users
  async listUsers(req, res) {
    const { items, meta } = await adminUserService.list(req.valid.query);
    return ok(res, items, meta);
  },
  async changeRole(req, res) {
    return ok(res, await adminUserService.changeRole(req.valid.params.id, req.valid.body.role, actor(req)));
  },

  // Audit
  async auditLogs(req, res) {
    const q = req.valid.query;
    const { items, total } = await auditService.list(q);
    return ok(res, items, pageMeta({ ...q, total }));
  },
};

module.exports = adminController;
