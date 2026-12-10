const { Router } = require('express');
const { authController } = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { loginRateLimiter } = require('../middleware/rateLimit');
const { registerSchema, loginSchema } = require('../validators/auth.schemas');

const router = Router();

router.post('/register', validate({ body: registerSchema }), authController.register);
router.post('/login', loginRateLimiter, validate({ body: loginSchema }), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);

module.exports = router;
