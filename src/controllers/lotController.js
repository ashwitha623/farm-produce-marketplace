const { get, all, run } = require('../config/db');
const {
  isValidDate,
  isPositiveNumber,
  isPositiveInt,
  parseIdParam,
  throwIfErrors,
} = require('../middleware/validate');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const ALLOWED_GRADES = ['A', 'B', 'C'];
const ALLOWED_STATUSES = ['available', 'sold_out', 'withdrawn'];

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

    const where = [];
    const params = [];

    if (search && search.trim()) {
      where.push('LOWER(p.name) LIKE LOWER(?)');
      params.push(`%${search.trim()}%`);
    }
    if (district && district.trim()) {
      where.push('LOWER(f.district) = LOWER(?)');
      params.push(district.trim());
    }
    if (qualityGrade) {
      const grade = qualityGrade.toUpperCase();
      if (!ALLOWED_GRADES.includes(grade)) {
        throw new AppError('qualityGrade must be A, B, or C.', 400);
      }
      where.push('l.quality_grade = ?');
      params.push(grade);
    }
    if (status) {
      if (!ALLOWED_STATUSES.includes(status)) {
        throw new AppError(`status must be one of: ${ALLOWED_STATUSES.join(', ')}.`, 400);
      }
      where.push('l.status = ?');
      params.push(status);
    }
    if (minPrice !== undefined && minPrice !== '') {
      const min = Number(minPrice);
      if (!Number.isFinite(min) || min < 0) {
        throw new AppError('minPrice must be a non-negative number.', 400);
      }
      where.push('l.price_per_unit >= ?');
      params.push(min);
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      const max = Number(maxPrice);
      if (!Number.isFinite(max) || max < 0) {
        throw new AppError('maxPrice must be a non-negative number.', 400);
      }
      where.push('l.price_per_unit <= ?');
      params.push(max);
    }

    const sortColumnMap = {
      price: 'l.price_per_unit',
      harvestDate: 'l.harvest_date',
    };
    const sortColumn = sortColumnMap[sortBy];
    if (!sortColumn) {
      throw new AppError('sortBy must be "price" or "harvestDate".', 400);
    }
    const sortDirection = order.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const countRow = await get(
      `SELECT COUNT(*) AS total
       FROM lots l
       JOIN farmers f ON f.id = l.farmer_id
       JOIN produce_types p ON p.id = l.produce_type_id
       ${whereClause}`,
      params
    );

    const lots = await all(
      `SELECT
         l.id,
         l.farmer_id,
         f.farm_name,
         f.district,
         u.name AS farmer_name,
         l.produce_type_id,
         p.name AS produce_name,
         p.category AS produce_category,
         p.unit,
         l.quality_grade,
         l.quantity,
         l.price_per_unit,
         l.harvest_date,
         l.status,
         l.created_at
       FROM lots l
       JOIN farmers f ON f.id = l.farmer_id
       JOIN users u ON u.id = f.user_id
       JOIN produce_types p ON p.id = l.produce_type_id
       ${whereClause}
       ORDER BY ${sortColumn} ${sortDirection}, l.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const total = countRow.total;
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
    const id = parseIdParam(req.params.id, 'lot ID');
    const lot = await get(
      `SELECT
         l.id,
         l.farmer_id,
         f.farm_name,
         f.district,
         u.name AS farmer_name,
         l.produce_type_id,
         p.name AS produce_name,
         p.category AS produce_category,
         p.unit,
         l.quality_grade,
         l.quantity,
         l.price_per_unit,
         l.harvest_date,
         l.status,
         l.created_at
       FROM lots l
       JOIN farmers f ON f.id = l.farmer_id
       JOIN users u ON u.id = f.user_id
       JOIN produce_types p ON p.id = l.produce_type_id
       WHERE l.id = ?`,
      [id]
    );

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
      const ownFarmer = await get('SELECT id FROM farmers WHERE user_id = ?', [req.user.id]);
      if (!ownFarmer) {
        throw new AppError(
          'Create your farmer profile first using POST /api/farmers before listing a lot.',
          400
        );
      }
      resolvedFarmerId = ownFarmer.id;
    } else {
      resolvedFarmerId = Number(farmerId);
    }

    const parsedProduceTypeId = Number(produceTypeId);
    const parsedQuantity = Number(quantity);
    const parsedPrice = Number(pricePerUnit);
    const normalizedGrade = typeof qualityGrade === 'string' ? qualityGrade.toUpperCase() : '';

    const errors = [];
    if (!isPositiveInt(resolvedFarmerId)) {
      errors.push('farmerId must be a positive integer.');
    }
    if (!isPositiveInt(parsedProduceTypeId)) {
      errors.push('produceTypeId must be a positive integer.');
    }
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

    const farmer = await get('SELECT id FROM farmers WHERE id = ?', [resolvedFarmerId]);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }
    const produce = await get('SELECT id FROM produce_types WHERE id = ?', [parsedProduceTypeId]);
    if (!produce) {
      throw new AppError('Produce type not found.', 404);
    }

    const result = await run(
      `INSERT INTO lots (farmer_id, produce_type_id, quality_grade, quantity, price_per_unit, harvest_date, status)
       VALUES (?, ?, ?, ?, ?, ?, 'available')`,
      [resolvedFarmerId, parsedProduceTypeId, normalizedGrade, parsedQuantity, parsedPrice, harvestDate]
    );

    const created = await get(
      `SELECT
         l.id, l.farmer_id, f.farm_name, f.district,
         l.produce_type_id, p.name AS produce_name, p.unit,
         l.quality_grade, l.quantity, l.price_per_unit, l.harvest_date, l.status, l.created_at
       FROM lots l
       JOIN farmers f ON f.id = l.farmer_id
       JOIN produce_types p ON p.id = l.produce_type_id
       WHERE l.id = ?`,
      [result.id]
    );

    return sendSuccess(res, 201, 'Lot created successfully.', created);
  } catch (err) {
    next(err);
  }
}

async function updateLot(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'lot ID');
    const existing = await get(
      `SELECT l.*, f.user_id AS farmer_user_id
       FROM lots l
       JOIN farmers f ON f.id = l.farmer_id
       WHERE l.id = ?`,
      [id]
    );
    if (!existing) {
      throw new AppError('Lot not found.', 404);
    }

    if (req.user.role !== 'admin' && existing.farmer_user_id !== req.user.id) {
      throw new AppError('You can only update your own lots.', 403);
    }

    const { qualityGrade, quantity, pricePerUnit, harvestDate, status } = req.body || {};
    const errors = [];

    const nextGrade =
      qualityGrade !== undefined
        ? typeof qualityGrade === 'string'
          ? qualityGrade.toUpperCase()
          : ''
        : existing.quality_grade;
    if (!ALLOWED_GRADES.includes(nextGrade)) {
      errors.push('qualityGrade must be one of: A, B, C.');
    }

    const nextQuantity = quantity !== undefined ? Number(quantity) : existing.quantity;
    if (!Number.isFinite(nextQuantity) || nextQuantity < 0) {
      errors.push('quantity must be a non-negative number.');
    }

    const nextPrice = pricePerUnit !== undefined ? Number(pricePerUnit) : existing.price_per_unit;
    if (!isPositiveNumber(nextPrice)) {
      errors.push('pricePerUnit must be a positive number.');
    }

    const nextDate = harvestDate !== undefined ? harvestDate : existing.harvest_date;
    if (!isValidDate(nextDate)) {
      errors.push('harvestDate must be a valid date in YYYY-MM-DD format.');
    }

    let nextStatus = status !== undefined ? status : existing.status;
    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      errors.push(`status must be one of: ${ALLOWED_STATUSES.join(', ')}.`);
    }
    throwIfErrors(errors);

    if (nextQuantity === 0 && nextStatus === 'available') {
      nextStatus = 'sold_out';
    }

    await run(
      `UPDATE lots
       SET quality_grade = ?, quantity = ?, price_per_unit = ?, harvest_date = ?, status = ?
       WHERE id = ?`,
      [nextGrade, nextQuantity, nextPrice, nextDate, nextStatus, id]
    );

    const updated = await get(
      `SELECT
         l.id, l.farmer_id, f.farm_name, f.district,
         l.produce_type_id, p.name AS produce_name, p.unit,
         l.quality_grade, l.quantity, l.price_per_unit, l.harvest_date, l.status, l.created_at
       FROM lots l
       JOIN farmers f ON f.id = l.farmer_id
       JOIN produce_types p ON p.id = l.produce_type_id
       WHERE l.id = ?`,
      [id]
    );

    return sendSuccess(res, 200, 'Lot updated successfully.', updated);
  } catch (err) {
    next(err);
  }
}

async function deleteLot(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'lot ID');
    const existing = await get(
      `SELECT l.id, f.user_id AS farmer_user_id
       FROM lots l
       JOIN farmers f ON f.id = l.farmer_id
       WHERE l.id = ?`,
      [id]
    );
    if (!existing) {
      throw new AppError('Lot not found.', 404);
    }

    if (req.user.role !== 'admin' && existing.farmer_user_id !== req.user.id) {
      throw new AppError('You can only delete your own lots.', 403);
    }

    await run('DELETE FROM lots WHERE id = ?', [id]);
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
