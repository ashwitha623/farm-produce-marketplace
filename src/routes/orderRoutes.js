const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/roleCheck');
const orderController = require('../controllers/orderController');

const router = express.Router();

router.use(authenticate);

router.post('/', authorize('admin', 'buyer'), orderController.createOrder);
router.get('/', authorize('admin', 'farmer', 'buyer'), orderController.getAllOrders);
router.get('/:id', authorize('admin', 'farmer', 'buyer'), orderController.getOrderById);
router.put('/:id', authorize('admin', 'farmer', 'buyer'), orderController.updateOrder);
router.patch('/:id/cancel', authorize('admin', 'buyer'), orderController.cancelOrder);
router.delete('/:id', authorize('admin', 'buyer'), orderController.deleteOrder);

module.exports = router;