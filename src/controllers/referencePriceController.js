const { get, all, run } = require('../config/db');
const {
  isNonEmptyString,
  isValidDate,
  isPositiveInt,
  isPositiveNumber,
  parseIdParam,
  throwIfErrors,
} = require('../middleware/validate');
const {
  importMandiPricesFromFile,
  importMandiPricesFromStream,
} = require('../streams/mandiPriceImport');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

async function getAllReferencePrices(req, res, next) {
  try {
    const { produceTypeId, district, priceDate } = req.query;
    const where = [];
    const params = [];

    if (produceTypeId !== undefined && produceTypeId !== '') {
      const id = Number(produceTypeId);
      if (!isPositiveInt(id)) {
        throw new AppError('produceTypeId must be a positive integer.', 400);
      }
      where.push('rp.produce_type_id = ?');
      params.push(id);
    }
    if (district && district.trim()) {
      where.push('LOWER(rp.district) = LOWER(?)');
      params.push(district.trim());
    }
    if (priceDate) {
      if (!isValidDate(priceDate)) {
        throw new AppError('priceDate must be in YYYY-MM-DD format.', 400);
      }
      where.push('rp.price_date = ?');
      params.push(priceDate);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await all(
      `SELECT
         rp.id,
         rp.produce_type_id,
         p.name AS produce_name,
         p.unit,
         rp.district,
         rp.price_date,
         rp.min_price,
         rp.modal_price,
         rp.max_price
       FROM reference_prices rp
       JOIN produce_types p ON p.id = rp.produce_type_id
       ${whereClause}
       ORDER BY rp.price_date DESC, p.name ASC`,
      params
    );

    return sendSuccess(res, 200, 'Reference prices fetched successfully.', rows);
  } catch (err) {
    next(err);
  }
}

async function getReferencePriceById(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'reference price ID');
    const row = await get(
      `SELECT
         rp.id,
         rp.produce_type_id,
         p.name AS produce_name,
         p.unit,
         rp.district,
         rp.price_date,
         rp.min_price,
         rp.modal_price,
         rp.max_price
       FROM reference_prices rp
       JOIN produce_types p ON p.id = rp.produce_type_id
       WHERE rp.id = ?`,
      [id]
    );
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
    const parsedProduceId = Number(produceTypeId);
    const min = Number(minPrice);
    const modal = Number(modalPrice);
    const max = Number(maxPrice);

    const errors = [];
    if (!isPositiveInt(parsedProduceId)) errors.push('produceTypeId must be a positive integer.');
    if (!isNonEmptyString(district, 2)) errors.push('district must be at least 2 characters.');
    if (!isValidDate(priceDate)) errors.push('priceDate must be in YYYY-MM-DD format.');
    if (!isPositiveNumber(min)) errors.push('minPrice must be a positive number.');
    if (!isPositiveNumber(modal)) errors.push('modalPrice must be a positive number.');
    if (!isPositiveNumber(max)) errors.push('maxPrice must be a positive number.');
    if (errors.length === 0 && !(min <= modal && modal <= max)) {
      errors.push('Prices must satisfy minPrice <= modalPrice <= maxPrice.');
    }
    throwIfErrors(errors);

    const produce = await get('SELECT id FROM produce_types WHERE id = ?', [parsedProduceId]);
    if (!produce) {
      throw new AppError('Produce type not found.', 404);
    }

    const result = await run(
      `INSERT INTO reference_prices (produce_type_id, district, price_date, min_price, modal_price, max_price)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [parsedProduceId, district.trim(), priceDate, min, modal, max]
    );

    const created = await get(
      `SELECT rp.id, rp.produce_type_id, p.name AS produce_name, p.unit,
              rp.district, rp.price_date, rp.min_price, rp.modal_price, rp.max_price
       FROM reference_prices rp
       JOIN produce_types p ON p.id = rp.produce_type_id
       WHERE rp.id = ?`,
      [result.id]
    );

    return sendSuccess(res, 201, 'Reference price created successfully.', created);
  } catch (err) {
    next(err);
  }
}

async function updateReferencePrice(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'reference price ID');
    const existing = await get('SELECT * FROM reference_prices WHERE id = ?', [id]);
    if (!existing) {
      throw new AppError('Reference price not found.', 404);
    }

    const { district, priceDate, minPrice, modalPrice, maxPrice } = req.body || {};
    const nextDistrict = district !== undefined ? district : existing.district;
    const nextDate = priceDate !== undefined ? priceDate : existing.price_date;
    const nextMin = minPrice !== undefined ? Number(minPrice) : existing.min_price;
    const nextModal = modalPrice !== undefined ? Number(modalPrice) : existing.modal_price;
    const nextMax = maxPrice !== undefined ? Number(maxPrice) : existing.max_price;

    const errors = [];
    if (!isNonEmptyString(nextDistrict, 2)) errors.push('district must be at least 2 characters.');
    if (!isValidDate(nextDate)) errors.push('priceDate must be in YYYY-MM-DD format.');
    if (!isPositiveNumber(nextMin)) errors.push('minPrice must be a positive number.');
    if (!isPositiveNumber(nextModal)) errors.push('modalPrice must be a positive number.');
    if (!isPositiveNumber(nextMax)) errors.push('maxPrice must be a positive number.');
    if (errors.length === 0 && !(nextMin <= nextModal && nextModal <= nextMax)) {
      errors.push('Prices must satisfy minPrice <= modalPrice <= maxPrice.');
    }
    throwIfErrors(errors);

    await run(
      `UPDATE reference_prices
       SET district = ?, price_date = ?, min_price = ?, modal_price = ?, max_price = ?
       WHERE id = ?`,
      [nextDistrict.trim(), nextDate, nextMin, nextModal, nextMax, id]
    );

    const updated = await get(
      `SELECT rp.id, rp.produce_type_id, p.name AS produce_name, p.unit,
              rp.district, rp.price_date, rp.min_price, rp.modal_price, rp.max_price
       FROM reference_prices rp
       JOIN produce_types p ON p.id = rp.produce_type_id
       WHERE rp.id = ?`,
      [id]
    );

    return sendSuccess(res, 200, 'Reference price updated successfully.', updated);
  } catch (err) {
    next(err);
  }
}

async function deleteReferencePrice(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'reference price ID');
    const existing = await get('SELECT id FROM reference_prices WHERE id = ?', [id]);
    if (!existing) {
      throw new AppError('Reference price not found.', 404);
    }

    await run('DELETE FROM reference_prices WHERE id = ?', [id]);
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
      // Stream directly from the incoming HTTP request body
      summary = await importMandiPricesFromStream(req);
    } else {
      // Stream from a CSV file inside data/ (defaults to data/sample-mandi-prices.csv)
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
