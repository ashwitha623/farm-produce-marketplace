const ReferencePrice = require('../models/ReferencePrice');
const ProduceType = require('../models/ProduceType');
const { isValidDate, ensureObjectId, escapeRegex } = require('../middleware/validate');
const {
  importMandiPricesFromFile,
  importMandiPricesFromStream,
} = require('../streams/mandiPriceImport');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

async function getAllReferencePrices(req, res, next) {
  try {
    const { produceTypeId, district, priceDate } = req.query;
    const filter = {};

    if (produceTypeId) {
      ensureObjectId(produceTypeId, 'produceTypeId');
      filter.produceType = produceTypeId;
    }
    if (district && district.trim()) {
      filter.district = { $regex: `^${escapeRegex(district.trim())}$`, $options: 'i' };
    }
    if (priceDate) {
      if (!isValidDate(priceDate)) {
        throw new AppError('priceDate must be in YYYY-MM-DD format.', 400);
      }
      filter.priceDate = priceDate;
    }

    const rows = await ReferencePrice.find(filter)
      .populate('produceType', 'name category unit')
      .sort({ priceDate: -1, district: 1 });

    return sendSuccess(res, 200, 'Reference prices fetched successfully.', rows);
  } catch (err) {
    next(err);
  }
}

async function getReferencePriceById(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'reference price ID');
    const row = await ReferencePrice.findById(id).populate('produceType', 'name category unit');
    if (!row) {
      throw new AppError('Reference price not found.', 404);
    }

    return sendSuccess(res, 200, 'Reference price fetched successfully.', row);
  } catch (err) {
    next(err);
  }
}

async function createReferencePrice(req, res, next) {
  try {
    const { produceTypeId, district, priceDate, minPrice, modalPrice, maxPrice } = req.body || {};
    ensureObjectId(produceTypeId, 'produceTypeId');

    const produce = await ProduceType.findById(produceTypeId);
    if (!produce) {
      throw new AppError('Produce type not found.', 404);
    }

    const created = await ReferencePrice.create({
      produceType: produceTypeId,
      district,
      priceDate,
      minPrice: Number(minPrice),
      modalPrice: Number(modalPrice),
      maxPrice: Number(maxPrice),
    });

    const populated = await ReferencePrice.findById(created._id).populate(
      'produceType',
      'name category unit'
    );
    return sendSuccess(res, 201, 'Reference price created successfully.', populated);
  } catch (err) {
    next(err);
  }
}

async function updateReferencePrice(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'reference price ID');
    const existing = await ReferencePrice.findById(id);
    if (!existing) {
      throw new AppError('Reference price not found.', 404);
    }

    const { district, priceDate, minPrice, modalPrice, maxPrice } = req.body || {};
    if (district !== undefined) existing.district = district;
    if (priceDate !== undefined) existing.priceDate = priceDate;
    if (minPrice !== undefined) existing.minPrice = Number(minPrice);
    if (modalPrice !== undefined) existing.modalPrice = Number(modalPrice);
    if (maxPrice !== undefined) existing.maxPrice = Number(maxPrice);

    await existing.save();

    const populated = await ReferencePrice.findById(existing._id).populate(
      'produceType',
      'name category unit'
    );
    return sendSuccess(res, 200, 'Reference price updated successfully.', populated);
  } catch (err) {
    next(err);
  }
}

async function deleteReferencePrice(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'reference price ID');
    const existing = await ReferencePrice.findById(id);
    if (!existing) {
      throw new AppError('Reference price not found.', 404);
    }

    await ReferencePrice.findByIdAndDelete(id);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function importMandiPrices(req, res, next) {
  try {
    const contentType = req.headers['content-type'] || '';
    let summary;

    if (contentType.includes('text/csv')) {
      summary = await importMandiPricesFromStream(req);
    } else {
      const filePath = req.body && req.body.filePath;
      summary = await importMandiPricesFromFile(filePath);
    }

    return sendSuccess(res, 200, 'Mandi price sheet stream import completed.', summary);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAllReferencePrices,
  getReferencePriceById,
  createReferencePrice,
  updateReferencePrice,
  deleteReferencePrice,
  importMandiPrices,
};
