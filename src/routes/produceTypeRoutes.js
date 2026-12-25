const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/roleCheck');
const produceTypeController = require('../controllers/produceTypeController');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('admin', 'farmer', 'buyer'), produceTypeController.getAllProduceTypes);
router.get('/:id', authorize('admin', 'farmer', 'buyer'), produceTypeController.getProduceTypeById);
router.post('/', authorize('admin'), produceTypeController.createProduceType);
router.put('/:id', authorize('admin'), produceTypeController.updateProduceType);
router.delete('/:id', authorize('admin'), produceTypeController.deleteProduceType);

module.exports = router;
