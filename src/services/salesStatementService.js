const fs = require('fs/promises');
const path = require('path');
const config = require('../config/env');
const Farmer = require('../models/Farmer');
const Lot = require('../models/Lot');
const Order = require('../models/Order');
const AppError = require('../utils/AppError');

function getStatementPath(farmerId) {
  const fileName = `farmer-${farmerId}-sales-statement.txt`;
  return {
    fileName,
    filePath: path.join(config.paths.statementsDir, fileName),
  };
}

async function generateSalesStatement(farmerId) {
  const farmer = await Farmer.findById(farmerId).populate('user', 'name email');
  if (!farmer) {
    throw new AppError('Farmer not found.', 404);
  }

  const farmerLots = await Lot.find({ farmer: farmer._id }).select('_id');
  const lotIds = farmerLots.map((lot) => lot._id);

  const orders = await Order.find({ lot: { $in: lotIds } })
    .populate({
      path: 'lot',
      select: 'qualityGrade produceType',
      populate: { path: 'produceType', select: 'name unit' },
    })
    .populate('buyer', 'name email')
    .sort({ createdAt: -1 });

  const nonCancelledOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = nonCancelledOrders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
  const completedRevenue = orders
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + Number(o.totalAmount), 0);

  const lines = [
    '====================================================================',
    '               FARM PRODUCE MARKETPLACE - SALES STATEMENT',
    '====================================================================',
    `Generated At : ${new Date().toISOString()}`,
    `Farmer ID    : ${farmer._id}`,
    `Farmer Name  : ${farmer.user.name} (${farmer.user.email})`,
    `Farm Name    : ${farmer.farmName}`,
    `Location     : ${farmer.village ? `${farmer.village}, ` : ''}${farmer.district}`,
    `Phone        : ${farmer.phone}`,
    '--------------------------------------------------------------------',
    `Total Orders     : ${orders.length}`,
    `Active Revenue   : INR ${totalRevenue.toFixed(2)}`,
    `Completed Revenue: INR ${completedRevenue.toFixed(2)}`,
    '--------------------------------------------------------------------',
    'ORDER DETAILS:',
  ];

  if (orders.length === 0) {
    lines.push('  No orders recorded for this farmer yet.');
  } else {
    for (const o of orders) {
      const produceName = o.lot && o.lot.produceType ? o.lot.produceType.name : 'Produce';
      const unit = o.lot && o.lot.produceType ? o.lot.produceType.unit : 'unit';
      const grade = o.lot ? o.lot.qualityGrade : '-';
      const buyerName = o.buyer ? o.buyer.name : 'Buyer';
      const created = o.createdAt ? o.createdAt.toISOString() : '';

      lines.push(
        `  #${o._id} | ${created} | ${produceName} (Grade ${grade}) | ` +
          `${o.quantity} ${unit} x ${o.unitPrice} = INR ${Number(o.totalAmount).toFixed(2)} | ` +
          `Buyer: ${buyerName} | Status: ${o.status.toUpperCase()}`
      );
    }
  }

  lines.push('====================================================================');
  const content = lines.join('\n') + '\n';

  await fs.mkdir(config.paths.statementsDir, { recursive: true });
  const { fileName, filePath } = getStatementPath(farmer._id);
  await fs.writeFile(filePath, content, 'utf8');

  const byteSize = Buffer.byteLength(content, 'utf8');

  return {
    fileName,
    relativePath: `data/statements/${fileName}`,
    byteSize,
    totalOrders: orders.length,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    completedRevenue: Number(completedRevenue.toFixed(2)),
    content,
  };
}

async function readSalesStatement(farmerId) {
  const { fileName, filePath } = getStatementPath(farmerId);

  try {
    const [content, stats] = await Promise.all([
      fs.readFile(filePath, 'utf8'),
      fs.stat(filePath),
    ]);

    return {
      fileName,
      relativePath: `data/statements/${fileName}`,
      byteSize: stats.size,
      updatedAt: stats.mtime.toISOString(),
      content,
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new AppError(
        'Sales statement file not found. Generate it first using POST /api/farmers/:id/sales-statement.',
        404
      );
    }
    throw err;
  }
}

module.exports = { generateSalesStatement, readSalesStatement };
