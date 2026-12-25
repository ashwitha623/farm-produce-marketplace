const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/roleCheck');
const orderController = require('../controllers/orderController');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('admin', 'farmer', 'buyer'), orderController.getAllOrders);
router.get('/:id', authorize('admin', 'farmer', 'buyer'), orderController.getOrderById);
router.post('/', authorize('admin', 'buyer'), orderController.createOrder);
router.put('/:id', authorize('admin', 'farmer', 'buyer'), orderController.updateOrder);
router.delete('/:id', authorize('admin', 'buyer'), orderController.deleteOrder);

module.exports = router;
