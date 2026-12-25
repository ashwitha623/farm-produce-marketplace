const ProduceType = require('../models/ProduceType');
const Lot = require('../models/Lot');
const { ensureObjectId, escapeRegex } = require('../middleware/validate');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

async function getAllProduceTypes(req, res, next) {
  try {
    const items = await ProduceType.find().sort({ name: 1 });
    return sendSuccess(res, 200, 'Produce types fetched successfully.', items);
  } catch (err) {
    next(err);
  }
}

async function getProduceTypeById(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'produce type ID');
    const item = await ProduceType.findById(id);
    if (!item) {
      throw new AppError('Produce type not found.', 404);
    }
    return sendSuccess(res, 200, 'Produce type fetched successfully.', item);
  } catch (err) {
    next(err);
  }
}

async function createProduceType(req, res, next) {
  try {
    const { name, category, unit = 'kg' } = req.body || {};

    if (typeof name === 'string' && name.trim()) {
      const existing = await ProduceType.findOne({
        name: { $regex: `^${escapeRegex(name.trim())}$`, $options: 'i' },
      });
      if (existing) {
        throw new AppError('Produce type with this name already exists.', 409);
      }
    }

    const created = await ProduceType.create({ name, category, unit });
    return sendSuccess(res, 201, 'Produce type created successfully.', created);
  } catch (err) {
    next(err);
  }
}

async function updateProduceType(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'produce type ID');
    const existing = await ProduceType.findById(id);
    if (!existing) {
      throw new AppError('Produce type not found.', 404);
    }

    const { name, category, unit } = req.body || {};
    if (name !== undefined && name.trim().toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await ProduceType.findOne({
        name: { $regex: `^${escapeRegex(name.trim())}$`, $options: 'i' },
        _id: { $ne: id },
      });
      if (duplicate) {
        throw new AppError('Produce type with this name already exists.', 409);
      }
      existing.name = name;
    }

    if (category !== undefined) existing.category = category;
    if (unit !== undefined) existing.unit = unit;

    await existing.save();
    return sendSuccess(res, 200, 'Produce type updated successfully.', existing);
  } catch (err) {
    next(err);
  }
}

async function deleteProduceType(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'produce type ID');
    const existing = await ProduceType.findById(id);
    if (!existing) {
      throw new AppError('Produce type not found.', 404);
    }

    const usedInLots = await Lot.countDocuments({ produceType: id });
    if (usedInLots > 0) {
      throw new AppError('Cannot delete produce type because lots reference it.', 409);
    }

    await ProduceType.findByIdAndDelete(id);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAllProduceTypes,
  getProduceTypeById,
  createProduceType,
  updateProduceType,
  deleteProduceType,
};
