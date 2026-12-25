const { get, all, run } = require('../config/db');
const {
  PHONE_REGEX,
  isNonEmptyString,
  isPositiveInt,
  parseIdParam,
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
    const farmers = await all(
      `SELECT
         f.id,
         f.user_id,
         u.name AS owner_name,
         u.email,
         f.farm_name,
         f.district,
         f.village,
         f.phone,
         f.created_at,
         COUNT(l.id) AS lot_count
       FROM farmers f
       JOIN users u ON u.id = f.user_id
       LEFT JOIN lots l ON l.farmer_id = f.id
       GROUP BY f.id
       ORDER BY f.id DESC`
    );

    return sendSuccess(res, 200, 'Farmers fetched successfully.', farmers);
  } catch (err) {
    next(err);
  }
}

async function getFarmerById(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'farmer ID');
    const farmer = await get(
      `SELECT
         f.id,
         f.user_id,
         u.name AS owner_name,
         u.email,
         f.farm_name,
         f.district,
         f.village,
         f.phone,
         f.created_at
       FROM farmers f
       JOIN users u ON u.id = f.user_id
       WHERE f.id = ?`,
      [id]
    );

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

    const targetUserId = req.user.role === 'admin' && userId !== undefined ? Number(userId) : req.user.id;
    if (!isPositiveInt(targetUserId)) {
      errors.push('userId must be a positive integer.');
    }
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

    const targetUser = await get('SELECT id, role FROM users WHERE id = ?', [targetUserId]);
    if (!targetUser) {
      throw new AppError('Target user not found.', 404);
    }
    if (targetUser.role !== 'farmer') {
      throw new AppError('Farmer profile can only be linked to a user with role "farmer".', 400);
    }

    const existing = await get('SELECT id FROM farmers WHERE user_id = ?', [targetUserId]);
    if (existing) {
      throw new AppError('Farmer profile already exists for this user.', 409);
    }

    const result = await run(
      'INSERT INTO farmers (user_id, farm_name, district, village, phone) VALUES (?, ?, ?, ?, ?)',
      [targetUserId, farmName.trim(), district.trim(), village ? village.trim() : null, phone.trim()]
    );

    const created = await get(
      `SELECT f.id, f.user_id, u.name AS owner_name, u.email, f.farm_name, f.district, f.village, f.phone, f.created_at
       FROM farmers f
       JOIN users u ON u.id = f.user_id
       WHERE f.id = ?`,
      [result.id]
    );

    return sendSuccess(res, 201, 'Farmer profile created successfully.', created);
  } catch (err) {
    next(err);
  }
}

async function updateFarmer(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'farmer ID');
    const farmer = await get('SELECT * FROM farmers WHERE id = ?', [id]);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user_id !== req.user.id) {
      throw new AppError('You can only update your own farmer profile.', 403);
    }

    const { farmName, district, village, phone } = req.body || {};
    const errors = [];

    if (farmName !== undefined && !isNonEmptyString(farmName, 2)) {
      errors.push('farmName must be at least 2 characters.');
    }
    if (district !== undefined && !isNonEmptyString(district, 2)) {
      errors.push('district must be at least 2 characters.');
    }
    if (village !== undefined && village !== null && village !== '' && !isNonEmptyString(village, 2)) {
      errors.push('village must be at least 2 characters when provided.');
    }
    if (phone !== undefined && (typeof phone !== 'string' || !PHONE_REGEX.test(phone.trim()))) {
      errors.push('phone must contain 10 to 15 digits.');
    }
    throwIfErrors(errors);

    const nextFarmName = farmName !== undefined ? farmName.trim() : farmer.farm_name;
    const nextDistrict = district !== undefined ? district.trim() : farmer.district;
    const nextVillage =
      village === undefined ? farmer.village : village ? village.trim() : null;
    const nextPhone = phone !== undefined ? phone.trim() : farmer.phone;

    await run(
      'UPDATE farmers SET farm_name = ?, district = ?, village = ?, phone = ? WHERE id = ?',
      [nextFarmName, nextDistrict, nextVillage, nextPhone, id]
    );

    const updated = await get(
      `SELECT f.id, f.user_id, u.name AS owner_name, u.email, f.farm_name, f.district, f.village, f.phone, f.created_at
       FROM farmers f
       JOIN users u ON u.id = f.user_id
       WHERE f.id = ?`,
      [id]
    );

    return sendSuccess(res, 200, 'Farmer profile updated successfully.', updated);
  } catch (err) {
    next(err);
  }
}

async function deleteFarmer(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'farmer ID');
    const farmer = await get('SELECT id, user_id FROM farmers WHERE id = ?', [id]);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user_id !== req.user.id) {
      throw new AppError('You can only delete your own farmer profile.', 403);
    }

    await run('DELETE FROM farmers WHERE id = ?', [id]);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function createFarmerSalesStatement(req, res, next) {
  try {
    const id = parseIdParam(req.params.id, 'farmer ID');
    const farmer = await get('SELECT id, user_id FROM farmers WHERE id = ?', [id]);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user_id !== req.user.id) {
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
    const id = parseIdParam(req.params.id, 'farmer ID');
    const farmer = await get('SELECT id, user_id FROM farmers WHERE id = ?', [id]);
    if (!farmer) {
      throw new AppError('Farmer not found.', 404);
    }

    if (req.user.role !== 'admin' && farmer.user_id !== req.user.id) {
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
