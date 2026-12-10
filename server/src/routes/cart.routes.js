const { Router } = require('express');
const cartController = require('../controllers/cart.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const {
  addItemSchema,
  updateItemSchema,
  productIdParam,
  guestItemsSchema,
} = require('../validators/cart.schemas');

const router = Router();

// Public: price a guest cart held in localStorage.
router.post('/quote', validate({ body: guestItemsSchema }), cartController.quote);

router.use(authenticate);
router.get('/', cartController.get);
router.delete('/', cartController.clear);
router.post('/items', validate({ body: addItemSchema }), cartController.addItem);
router.patch('/items/:productId', validate({ params: productIdParam, body: updateItemSchema }), cartController.updateItem);
router.delete('/items/:productId', validate({ params: productIdParam }), cartController.removeItem);
router.post('/merge', validate({ body: guestItemsSchema }), cartController.merge);

module.exports = router;
