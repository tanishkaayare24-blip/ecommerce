const { Router } = require('express');
const multer = require('multer');
const c = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize, ADMIN_ROLES } = require('../middleware/auth');
const ApiError = require('../utils/ApiError');
const s = require('../validators/admin.schemas');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /csv|excel|text\/plain/.test(file.mimetype) || file.originalname.toLowerCase().endsWith('.csv');
    cb(ok ? null : ApiError.badRequest('Only .csv files are accepted'), ok);
  },
});

const router = Router();

// Every admin route: must be logged in AND have an admin role.
router.use(authenticate, authorize(...ADMIN_ROLES));

router.get('/stats/overview', c.overview);
router.get('/stats/sales', validate({ query: s.salesQuery }), c.sales);
router.get('/stats/low-stock', c.lowStock);

router.get('/products', validate({ query: s.adminProductQuery }), c.listProducts);
router.post('/products', validate({ body: s.productBody }), c.createProduct);
router.post('/products/import', upload.single('file'), c.importProducts);
router.get('/products/:id', validate({ params: s.idParam }), c.getProduct);
router.put('/products/:id', validate({ params: s.idParam, body: s.productUpdateBody }), c.updateProduct);
router.patch('/products/:id/stock', validate({ params: s.idParam, body: s.stockBody }), c.adjustStock);
router.delete('/products/:id', validate({ params: s.idParam }), c.deactivateProduct);

router.get('/orders', validate({ query: s.adminOrderQuery }), c.listOrders);
router.post('/orders/bulk-status', validate({ body: s.bulkStatusBody }), c.bulkOrderStatus);
router.get('/orders/:id', validate({ params: s.idParam }), c.getOrder);
router.patch('/orders/:id/status', validate({ params: s.idParam, body: s.statusBody }), c.updateOrderStatus);

router.get('/users', validate({ query: s.userQuery }), c.listUsers);
router.patch('/users/:id/role', authorize('SUPER_ADMIN'), validate({ params: s.idParam, body: s.roleBody }), c.changeRole);

router.get('/audit-logs', validate({ query: s.auditQuery }), c.auditLogs);

module.exports = router;
