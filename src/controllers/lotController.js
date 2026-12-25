const Lot = require('../models/Lot');
const Farmer = require('../models/Farmer');
const ProduceType = require('../models/ProduceType');
const {
  isValidDate,
  isPositiveNumber,
  ensureObjectId,
  escapeRegex,
  throwIfErrors,
} = require('../middleware/validate');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const ALLOWED_GRADES = ['A', 'B', 'C'];
const ALLOWED_STATUSES = ['available', 'sold_out', 'withdrawn'];

/**
 * M9 Query API: GET /api/lots
 * Supports case-insensitive produce name search, district, qualityGrade, status,
 * price range (minPrice, maxPrice), sortBy (price | harvestDate), order (asc | desc),
 * and pagination (page, limit) — all together.
 */
async function getAllLots(req, res, next) {
  try {
    const {
      search,
      district,
      qualityGrade,
      status,
      minPrice,
      maxPrice,
      sortBy = 'harvestDate',
      order = 'desc',
      page = '1',
      limit = '10',
    } = req.query;

    const filter = {};

    // Case-insensitive search on produce name
    if (search && search.trim()) {
      const matchingProduces = await ProduceType.find({
        name: { $regex: escapeRegex(search.trim()), $options: 'i' },
      }).select('_id');
      filter.produceType = { $in: matchingProduces.map((p) => p._id) };
    }

    // Case-insensitive filter on farmer's district
    if (district && district.trim()) {
      const matchingFarmers = await Farmer.find({
        district: { $regex: `^${escapeRegex(district.trim())}$`, $options: 'i' },
      }).select('_id');
      filter.farmer = { $in: matchingFarmers.map((f) => f._id) };
    }

    if (qualityGrade) {
      const grade = qualityGrade.toUpperCase();
      if (!ALLOWED_GRADES.includes(grade)) {
        throw new AppError('qualityGrade must be A, B, or C.', 400);
      }
      filter.qualityGrade = grade;
    }

    if (status) {
      if (!ALLOWED_STATUSES.includes(status)) {
        throw new AppError(`status must be one of: ${ALLOWED_STATUSES.join(', ')}.`, 400);
      }
      filter.status = status;
    }

    if ((minPrice !== undefined && minPrice !== '') || (maxPrice !== undefined && maxPrice !== '')) {
      filter.pricePerUnit = {};
      if (minPrice !== undefined && minPrice !== '') {
        const min = Number(minPrice);
        if (!Number.isFinite(min) || min < 0) {
          throw new AppError('minPrice must be a non-negative number.', 400);
        }
        filter.pricePerUnit.$gte = min;
      }
      if (maxPrice !== undefined && maxPrice !== '') {
        const max = Number(maxPrice);
        if (!Number.isFinite(max) || max < 0) {
          throw new AppError('maxPrice must be a non-negative number.', 400);
        }
        filter.pricePerUnit.$lte = max;
      }
    }

    const sortFieldMap = {
      price: 'pricePerUnit',
      harvestDate: 'harvestDate',
    };
    const sortField = sortFieldMap[sortBy];
    if (!sortField) {
      throw new AppError('sortBy must be "price" or "harvestDate".', 400);
    }
    const sortDir = order.toLowerCase() === 'asc' ? 1 : -1;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const [total, lots] = await Promise.all([
      Lot.countDocuments(filter),
      Lot.find(filter)
        .populate({
          path: 'farmer',
          select: 'farmName district village phone user',
          populate: { path: 'user', select: 'name email' },
        })
        .populate('produceType', 'name category unit')
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limitNum),
    ]);

    return sendSuccess(res, 200, 'Lots fetched successfully.', lots, {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    next(err);
  }
}

async function getLotById(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'lot ID');
    const lot = await Lot.findById(id)
      .populate({
        path: 'farmer',
        select: 'farmName district village phone user',
        populate: { path: 'user', select: 'name email' },
      })
      .populate('produceType', 'name category unit');

    if (!lot) {
      throw new AppError('Lot not found.', 404);
    }

    return sendSuccess(res, 200, 'Lot fetched successfully.', lot);
  } catch (err) {
    next(err);
  }
}

async function createLot(req, res, next) {
  try {
    const {
      farmerId,
      produceTypeId,
      qualityGrade,
      quantity,
      pricePerUnit,
      harvestDate,
    } = req.body || {};

    let resolvedFarmerId;
    if (req.user.role === 'farmer') {
      const ownFarmer = await Farmer.findOne({ user: req.user.id });
      if (!ownFarmer) {
        throw new AppError(
          'Create your farmer profile first using POST /api/farmers before listing a lot.',
          400
        );
      }
      resolvedFarmerId = ownFarmer._id.toString();
    } else {
      resolvedFarmerId = farmerId;
    }

    ensureObjectId(resolvedFarmerId, 'farmerId');
    ensureObjectId(produceTypeId, 'produceTypeId');

    const parsedQuantity = Number(quantity);
    const parsedPrice = Number(pricePerUnit);
    const normalizedGrade = typeof qualityGrade === 'string' ? qualityGrade.toUpperCase() : '';

    const errors = [];
    if (!ALLOWED_GRADES.includes(normalizedGrade)) {
      errors.push('qualityGrade must be one of: A, B, C.');
    }
    if (!isPositiveNumber(parsedQuantity)) {
      errors.push('quantity must be a positive number.');
    }
    if (!isPositiveNumber(parsedPrice)) {
      errors.push('pricePerUnit must be a positive number.');
    }
    if (!isValidDate(harvestDate)) {
      errors.push('harvestDate must be a valid date in YYYY-MM-DD format.');
    }
    throwIfErrors(errors);

    const [farmer, produce] = await Promise.all([
      Farmer.findById(resolvedFarmerId),
      ProduceType.findById(produceTypeId),
    ]);
    if (!farmer) throw new AppError('Farmer not found.', 404);
    if (!produce) throw new AppError('Produce type not found.', 404);

    const created = await Lot.create({
      farmer: resolvedFarmerId,
      produceType: produceTypeId,
      qualityGrade: normalizedGrade,
      quantity: parsedQuantity,
      pricePerUnit: parsedPrice,
      harvestDate,
      status: 'available',
    });

    const populated = await Lot.findById(created._id)
      .populate('farmer', 'farmName district')
      .populate('produceType', 'name category unit');

    return sendSuccess(res, 201, 'Lot created successfully.', populated);
  } catch (err) {
    next(err);
  }
}

async function updateLot(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'lot ID');
    const existing = await Lot.findById(id).populate('farmer', 'user');
    if (!existing) {
      throw new AppError('Lot not found.', 404);
    }

    if (req.user.role !== 'admin' && existing.farmer.user.toString() !== req.user.id) {
      throw new AppError('You can only update your own lots.', 403);
    }

    const { qualityGrade, quantity, pricePerUnit, harvestDate, status } = req.body || {};

    if (qualityGrade !== undefined) existing.qualityGrade = String(qualityGrade).toUpperCase();
    if (quantity !== undefined) existing.quantity = Number(quantity);
    if (pricePerUnit !== undefined) existing.pricePerUnit = Number(pricePerUnit);
    if (harvestDate !== undefined) existing.harvestDate = harvestDate;
    if (status !== undefined) existing.status = status;

    if (existing.quantity === 0 && existing.status === 'available') {
      existing.status = 'sold_out';
    }

    await existing.save();

    const populated = await Lot.findById(existing._id)
      .populate('farmer', 'farmName district')
      .populate('produceType', 'name category unit');

    return sendSuccess(res, 200, 'Lot updated successfully.', populated);
  } catch (err) {
    next(err);
  }
}

async function deleteLot(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'lot ID');
    const existing = await Lot.findById(id).populate('farmer', 'user');
    if (!existing) {
      throw new AppError('Lot not found.', 404);
    }

    if (req.user.role !== 'admin' && existing.farmer.user.toString() !== req.user.id) {
      throw new AppError('You can only delete your own lots.', 403);
    }

    await Lot.findByIdAndDelete(id);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAllLots,
  getLotById,
  createLot,
  updateLot,
  deleteLot,
};
