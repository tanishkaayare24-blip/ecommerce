const { Router } = require('express');
const orderController = require('../controllers/order.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { checkoutSchema, paySchema, idParam, myOrdersQuery } = require('../validators/order.schemas');

const router = Router();
router.use(authenticate);

router.post('/checkout', validate({ body: checkoutSchema }), orderController.checkout);
router.get('/', validate({ query: myOrdersQuery }), orderController.listMine);
router.get('/:id', validate({ params: idParam }), orderController.getMine);
router.post('/:id/pay', validate({ params: idParam, body: paySchema }), orderController.pay);
router.post('/:id/cancel', validate({ params: idParam }), orderController.cancel);

module.exports = router;
