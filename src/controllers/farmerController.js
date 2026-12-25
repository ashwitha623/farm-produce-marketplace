const Farmer = require('../models/Farmer');
const User = require('../models/User');
const Lot = require('../models/Lot');
const {
  PHONE_REGEX,
  isNonEmptyString,
  ensureObjectId,
  throwIfErrors,
} = require('../middleware/validate');
const {
  generateSalesStatement,
  readSalesStatement,
} = require('../services/salesStatementService');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

async function getAllFarmers(req, res, next) {
  try {
    const farmers = await Farmer.find()
      .populate('user', 'name email role')
      .sort({ createdAt: -1 })
      .lean();

    const withCounts = await Promise.all(
      farmers.map(async (farmer) => {
        const lotCount = await Lot.countDocuments({ farmer: farmer._id });
        return { ...farmer, lotCount };
      })
    );

    return sendSuccess(res, 200, 'Farmers fetched successfully.', withCounts);
  } catch (err) {
    next(err);
  }
}

async function getFarmerById(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'farmer ID');
    const farmer = await Farmer.findById(id).populate('user', 'name email role');
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    return sendSuccess(res, 200, 'Farmer fetched successfully.', farmer);
  } catch (err) {
    next(err);
  }
}

async function createFarmer(req, res, next) {
  try {
    const { userId, farmName, district, village = null, phone } = req.body || {};
    const errors = [];

    const targetUserId =
      req.user.role === 'admin' && userId !== undefined ? String(userId) : req.user.id;
    ensureObjectId(targetUserId, 'userId');

    if (!isNonEmptyString(farmName, 2)) {
      errors.push('farmName must be at least 2 characters.');
    }
    if (!isNonEmptyString(district, 2)) {
      errors.push('district must be at least 2 characters.');
    }
    if (village !== null && village !== '' && !isNonEmptyString(village, 2)) {
      errors.push('village must be at least 2 characters when provided.');
    }
    if (typeof phone !== 'string' || !PHONE_REGEX.test(phone.trim())) {
      errors.push('phone must contain 10 to 15 digits.');
    }
    throwIfErrors(errors);

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      throw new AppError('Target user not found.', 404);
    }
    if (targetUser.role !== 'farmer') {
      throw new AppError('Farmer profile can only be linked to a user with role "farmer".', 400);
    }

    const existing = await Farmer.findOne({ user: targetUserId });
    if (existing) {
      throw new AppError('Farmer profile already exists for this user.', 409);
    }

    const created = await Farmer.create({
      user: targetUserId,
      farmName: farmName.trim(),
      district: district.trim(),
      village: village ? village.trim() : null,
      phone: phone.trim(),
    });

    const populated = await Farmer.findById(created._id).populate('user', 'name email role');
    return sendSuccess(res, 201, 'Farmer profile created successfully.', populated);
  } catch (err) {
    next(err);
  }
}

async function updateFarmer(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'farmer ID');
    const farmer = await Farmer.findById(id);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user.toString() !== req.user.id) {
      throw new AppError('You can only update your own farmer profile.', 403);
    }

    const { farmName, district, village, phone } = req.body || {};
    if (farmName !== undefined) farmer.farmName = farmName;
    if (district !== undefined) farmer.district = district;
    if (village !== undefined) farmer.village = village ? village.trim() : null;
    if (phone !== undefined) farmer.phone = phone;

    await farmer.save();

    const populated = await Farmer.findById(farmer._id).populate('user', 'name email role');
    return sendSuccess(res, 200, 'Farmer profile updated successfully.', populated);
  } catch (err) {
    next(err);
  }
}

async function deleteFarmer(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'farmer ID');
    const farmer = await Farmer.findById(id);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user.toString() !== req.user.id) {
      throw new AppError('You can only delete your own farmer profile.', 403);
    }

    const lotCount = await Lot.countDocuments({ farmer: farmer._id });
    if (lotCount > 0) {
      throw new AppError('Cannot delete farmer profile while harvest lots exist.', 409);
    }

    await Farmer.findByIdAndDelete(id);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function createFarmerSalesStatement(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'farmer ID');
    const farmer = await Farmer.findById(id);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user.toString() !== req.user.id) {
      throw new AppError('You can only generate your own sales statement.', 403);
    }

    const statement = await generateSalesStatement(id);
    return sendSuccess(res, 201, 'Sales statement file generated successfully.', statement);
  } catch (err) {
    next(err);
  }
}

async function getFarmerSalesStatement(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'farmer ID');
    const farmer = await Farmer.findById(id);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user.toString() !== req.user.id) {
      throw new AppError('You can only view your own sales statement.', 403);
    }

    const statement = await readSalesStatement(id);
    return sendSuccess(res, 200, 'Sales statement fetched successfully.', statement);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAllFarmers,
  getFarmerById,
  createFarmer,
  updateFarmer,
  deleteFarmer,
  createFarmerSalesStatement,
  getFarmerSalesStatement,
};
