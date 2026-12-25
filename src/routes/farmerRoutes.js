const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/roleCheck');
const farmerController = require('../controllers/farmerController');

const router = express.Router();

router.use(authenticate);

// Owned by Samala Ashwitha (Presenter #1)
router.get('/', authorize('admin', 'farmer', 'buyer'), farmerController.getAllFarmers);
router.get('/:id', authorize('admin', 'farmer', 'buyer'), farmerController.getFarmerById);
router.post('/', authorize('admin', 'farmer'), farmerController.createFarmer);
router.put('/:id', authorize('admin', 'farmer'), farmerController.updateFarmer);
router.delete('/:id', authorize('admin', 'farmer'), farmerController.deleteFarmer);

// M6 File Task: Per-farmer sales statement (fs/promises + async/await)
router.post('/:id/sales-statement', authorize('admin', 'farmer'), farmerController.createFarmerSalesStatement);
router.get('/:id/sales-statement', authorize('admin', 'farmer'), farmerController.getFarmerSalesStatement);

module.exports = router;
