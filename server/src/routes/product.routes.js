const { Router } = require('express');
const productController = require('../controllers/product.controller');
const validate = require('../middleware/validate');
const { productListQuery, idParam } = require('../validators/product.schemas');

const productRouter = Router();
productRouter.get('/', validate({ query: productListQuery }), productController.list);
productRouter.get('/:id', validate({ params: idParam }), productController.detail);

const categoryRouter = Router();
categoryRouter.get('/', productController.categories);

module.exports = { productRouter, categoryRouter };
