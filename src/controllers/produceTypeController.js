const { get, all, run } = require('../config/db');
const { isNonEmptyString, parseIdParam, throwIfErrors } = require('../middleware/validate');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const ALLOWED_UNITS = ['kg', 'quintal', 'ton', 'dozen', 'bag'];

async function getAllProduceTypes(req, res, next) {
  try {
    const items = await all(
      'SELECT id, name, category, unit, created_at FROM produce_types ORDER BY name ASC'
    );
    return sendSuccess(res, 200, 'Produce types fetched successfully.', items);
  } catch (err) {
    next(err);
  }
}

async function getProduceTypeById(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'produce type ID');
    const item = await get(
      'SELECT id, name, category, unit, created_at FROM produce_types WHERE id = ?',
      [id]
    );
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
    const errors = [];

    if (!isNonEmptyString(name, 2)) {
      errors.push('name must be at least 2 characters.');
    }
    if (!isNonEmptyString(category, 2)) {
      errors.push('category must be at least 2 characters.');
    }
    if (!ALLOWED_UNITS.includes(unit)) {
      errors.push(`unit must be one of: ${ALLOWED_UNITS.join(', ')}.`);
    }
    throwIfErrors(errors);

    const existing = await get('SELECT id FROM produce_types WHERE LOWER(name) = LOWER(?)', [
      name.trim(),
    ]);
    if (existing) {
      throw new AppError('Produce type with this name already exists.', 409);
    }

    const result = await run(
      'INSERT INTO produce_types (name, category, unit) VALUES (?, ?, ?)',
      [name.trim(), category.trim(), unit]
    );
    const created = await get(
      'SELECT id, name, category, unit, created_at FROM produce_types WHERE id = ?',
      [result.id]
    );

    return sendSuccess(res, 201, 'Produce type created successfully.', created);
  } catch (err) {
    next(err);
  }
}

async function updateProduceType(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'produce type ID');
    const existing = await get('SELECT * FROM produce_types WHERE id = ?', [id]);
    if (!existing) {
      throw new AppError('Produce type not found.', 404);
    }

    const { name, category, unit } = req.body || {};
    const errors = [];

    if (name !== undefined && !isNonEmptyString(name, 2)) {
      errors.push('name must be at least 2 characters.');
    }
    if (category !== undefined && !isNonEmptyString(category, 2)) {
      errors.push('category must be at least 2 characters.');
    }
    if (unit !== undefined && !ALLOWED_UNITS.includes(unit)) {
      errors.push(`unit must be one of: ${ALLOWED_UNITS.join(', ')}.`);
    }
    throwIfErrors(errors);

    const nextName = name !== undefined ? name.trim() : existing.name;
    const nextCategory = category !== undefined ? category.trim() : existing.category;
    const nextUnit = unit !== undefined ? unit : existing.unit;

    if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await get(
        'SELECT id FROM produce_types WHERE LOWER(name) = LOWER(?) AND id != ?',
        [nextName, id]
      );
      if (duplicate) {
        throw new AppError('Produce type with this name already exists.', 409);
      }
    }

    await run(
      'UPDATE produce_types SET name = ?, category = ?, unit = ? WHERE id = ?',
      [nextName, nextCategory, nextUnit, id]
    );

    const updated = await get(
      'SELECT id, name, category, unit, created_at FROM produce_types WHERE id = ?',
      [id]
    );
    return sendSuccess(res, 200, 'Produce type updated successfully.', updated);
  } catch (err) {
    next(err);
  }
}

async function deleteProduceType(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'produce type ID');
    const existing = await get('SELECT id FROM produce_types WHERE id = ?', [id]);
    if (!existing) {
      throw new AppError('Produce type not found.', 404);
    }

    await run('DELETE FROM produce_types WHERE id = ?', [id]);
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
