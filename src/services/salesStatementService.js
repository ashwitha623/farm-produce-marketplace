const fs = require('fs/promises');
const path = require('path');
const config = require('../config/env');
const { get, all } = require('../config/db');
const AppError = require('../utils/AppError');

function getStatementPath(farmerId) {
  const fileName = `farmer-${farmerId}-sales-statement.txt`;
  return {
    fileName,
    filePath: path.join(config.paths.statementsDir, fileName),
  };
}

async function generateSalesStatement(farmerId) {
  const farmer = await get(
    `SELECT f.id, f.farm_name, f.district, f.village, f.phone, u.name AS owner_name, u.email
     FROM farmers f
     JOIN users u ON u.id = f.user_id
     WHERE f.id = ?`,
    [farmerId]
  );

  if (!farmer) {
    throw new AppError('Farmer not found.', 404);
  }

  const orders = await all(
    `SELECT
       o.id AS order_id,
       o.quantity,
       o.unit_price,
       o.total_amount,
       o.status,
       o.created_at,
       p.name AS produce_name,
       p.unit,
       l.quality_grade,
       bu.name AS buyer_name
     FROM orders o
     JOIN lots l ON l.id = o.lot_id
     JOIN produce_types p ON p.id = l.produce_type_id
     JOIN users bu ON bu.id = o.buyer_id
     WHERE l.farmer_id = ?
     ORDER BY o.created_at DESC`,
    [farmerId]
  );

  const nonCancelledOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = nonCancelledOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);
  const completedRevenue = orders
    .filter((o) => o.status === 'completed')
    .reduce((sum, o) => sum + Number(o.total_amount), 0);

  const lines = [
    '====================================================================',
    '               FARM PRODUCE MARKETPLACE - SALES STATEMENT',
    '====================================================================',
    `Generated At : ${new Date().toISOString()}`,
    `Farmer ID    : ${farmer.id}`,
    `Farmer Name  : ${farmer.owner_name} (${farmer.email})`,
    `Farm Name    : ${farmer.farm_name}`,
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
      lines.push(
        `  #${o.order_id} | ${o.created_at} | ${o.produce_name} (Grade ${o.quality_grade}) | ` +
          `${o.quantity} ${o.unit} x ${o.unit_price} = INR ${Number(o.total_amount).toFixed(2)} | ` +
          `Buyer: ${o.buyer_name} | Status: ${o.status.toUpperCase()}`
      );
    }
  }

  lines.push('====================================================================');
  const content = lines.join('\n') + '\n';

  await fs.mkdir(config.paths.statementsDir, { recursive: true });
  const { fileName, filePath } = getStatementPath(farmerId);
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
