const express = require('express');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/roleCheck');
const lotController = require('../controllers/lotController');

const router = express.Router();

router.use(authenticate);

// Query endpoint with search, district, qualityGrade, minPrice/maxPrice, sortBy, order, pagination
router.get('/', authorize('admin', 'farmer', 'buyer'), lotController.getAllLots);
router.get('/:id', authorize('admin', 'farmer', 'buyer'), lotController.getLotById);
router.post('/', authorize('admin', 'farmer'), lotController.createLot);
router.put('/:id', authorize('admin', 'farmer'), lotController.updateLot);
router.delete('/:id', authorize('admin', 'farmer'), lotController.deleteLot);

module.exports = router;
