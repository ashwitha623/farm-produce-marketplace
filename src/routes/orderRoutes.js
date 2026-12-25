const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/roleCheck');
const orderController = require('../controllers/orderController');

const router = express.Router();

router.use(authenticate);

router.post('/', authorize('buyer'), orderController.createOrder);
router.get('/', authorize('admin', 'farmer', 'buyer'), orderController.getAllOrders);
router.get('/:id', authorize('admin', 'farmer', 'buyer'), orderController.getOrderById);
router.patch('/:id/cancel', authorize('buyer'), orderController.cancelOrder);

module.exports = router;