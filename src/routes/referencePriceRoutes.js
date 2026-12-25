const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/roleCheck');
const referencePriceController = require('../controllers/referencePriceController');

const router = express.Router();

router.use(authenticate);

// M7 Stream Task: Import daily mandi CSV via Transform + pipeline
router.post('/import', authorize('admin'), referencePriceController.importMandiPrices);

router.get('/', authorize('admin', 'farmer', 'buyer'), referencePriceController.getAllReferencePrices);
router.get('/:id', authorize('admin', 'farmer', 'buyer'), referencePriceController.getReferencePriceById);
router.post('/', authorize('admin'), referencePriceController.createReferencePrice);
router.put('/:id', authorize('admin'), referencePriceController.updateReferencePrice);
router.delete('/:id', authorize('admin'), referencePriceController.deleteReferencePrice);

module.exports = router;
