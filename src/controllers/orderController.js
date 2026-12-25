
const { get, all, run } = require('../config/db');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const ORDER_STATUSES = ['placed', 'confirmed', 'completed', 'cancelled'];

// Create a new order
async function createOrder(req, res, next) {
  try {
    const rawLotId = req.body.lotId !== undefined ? req.body.lotId : req.body.lot_id;
    const lotId = Number(rawLotId);
    const quantity = Number(req.body.quantity);

    if (!Number.isInteger(lotId) || lotId <= 0) {
      throw new AppError('Valid lotId is required.', 400);
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new AppError('Quantity must be greater than zero.', 400);
    }

    const lot = await get(
      `SELECT id, farmer_id, quantity, price_per_unit, status
       FROM lots WHERE id = ?`,
      [lotId]
    );

    if (!lot || lot.status !== 'available') {
      throw new AppError('Lot is unavailable.', 409);
    }

    const unitPrice = lot.price_per_unit;
    const totalAmount = unitPrice * quantity;

    // Atomically reserve stock, preventing overselling.
    const stockUpdate = await run(
      `UPDATE lots
       SET quantity = quantity - ?,
           status = CASE
             WHEN quantity - ? = 0 THEN 'sold_out'
             ELSE 'available'
           END
       WHERE id = ?
         AND status = 'available'
         AND quantity >= ?`,
      [quantity, quantity, lotId, quantity]
    );

    if (stockUpdate.changes !== 1) {
      throw new AppError('Insufficient stock or lot unavailable.', 409);
    }

    try {
      const created = await run(
        `INSERT INTO orders
         (lot_id, buyer_id, quantity, unit_price, total_amount, status)
         VALUES (?, ?, ?, ?, ?, 'placed')`,
        [lotId, req.user.id, quantity, unitPrice, totalAmount]
      );

      const order = await get(
        `SELECT o.*, p.name AS produce_name
         FROM orders o
         JOIN lots l ON o.lot_id = l.id
         JOIN produce_types p ON l.produce_type_id = p.id
         WHERE o.id = ?`,
        [created.id]
      );

      return sendSuccess(res, 201, 'Order placed successfully.', order);
    } catch (insertError) {
      // Compensate if order insertion fails.
      await run(
        `UPDATE lots
         SET quantity = quantity + ?,
             status = 'available'
         WHERE id = ?`,
        [quantity, lotId]
      );
      throw insertError;
    }
  } catch (err) {
    next(err);
  }
}

// List orders according to user role
async function getAllOrders(req, res, next) {
  try {
    let sql = `
      SELECT o.*, u.name AS buyer_name,
             p.name AS produce_name,
             f.farm_name
      FROM orders o
      JOIN users u ON o.buyer_id = u.id
      JOIN lots l ON o.lot_id = l.id
      JOIN farmers f ON l.farmer_id = f.id
      JOIN produce_types p ON l.produce_type_id = p.id
    `;

    const params = [];

    if (req.user.role === 'buyer') {
      sql += ' WHERE o.buyer_id = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'farmer') {
      sql += ' WHERE f.user_id = ?';
      params.push(req.user.id);
    } else if (req.user.role !== 'admin') {
      throw new AppError('Access denied.', 403);
    }

    sql += ' ORDER BY o.created_at DESC';

    const orders = await all(sql, params);

    return sendSuccess(res, 200, 'Orders retrieved successfully.', orders);
  } catch (err) {
    next(err);
  }
}

// Get one order
async function getOrderById(req, res, next) {
  try {
    const orderId = Number(req.params.id);

    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('Invalid order ID.', 400);
    }

    const order = await get(
      `SELECT o.*, u.name AS buyer_name, u.email AS buyer_email,
              p.name AS produce_name, f.farm_name, f.user_id AS farmer_user_id
       FROM orders o
       JOIN users u ON o.buyer_id = u.id
       JOIN lots l ON o.lot_id = l.id
       JOIN farmers f ON l.farmer_id = f.id
       JOIN produce_types p ON l.produce_type_id = p.id
       WHERE o.id = ?`,
      [orderId]
    );

    if (!order) {
      throw new AppError('Order not found.', 404);
    }

    const isAdmin = req.user.role === 'admin';
    const isBuyer = req.user.role === 'buyer' &&
      order.buyer_id === req.user.id;
    const isFarmer = req.user.role === 'farmer' &&
      order.farmer_user_id === req.user.id;

    if (!isAdmin && !isBuyer && !isFarmer) {
      throw new AppError('You do not have permission to view this order.', 403);
    }

    return sendSuccess(res, 200, 'Order retrieved successfully.', order);
  } catch (err) {
    next(err);
  }
}

// Cancel an order and restore stock
async function cancelOrder(req, res, next) {
  try {
    const orderId = Number(req.params.id);

    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('Invalid order ID.', 400);
    }

    const order = await get(
      'SELECT * FROM orders WHERE id = ?',
      [orderId]
    );

    if (!order) {
      throw new AppError('Order not found.', 404);
    }

    if (req.user.role !== 'admin' && order.buyer_id !== req.user.id) {
      throw new AppError('You cannot cancel another buyer’s order.', 403);
    }

    if (order.status !== 'placed') {
      throw new AppError('Only placed orders can be cancelled.', 409);
    }

    const updated = await run(
      `UPDATE orders SET status = 'cancelled'
       WHERE id = ? AND status = 'placed'`,
      [orderId]
    );

    if (updated.changes !== 1) {
      throw new AppError('Order cannot be cancelled.', 409);
    }

    const restored = await run(
      `UPDATE lots
       SET quantity = quantity + ?,
           status = CASE WHEN status = 'sold_out' THEN 'available' ELSE status END
       WHERE id = ?`,
      [order.quantity, order.lot_id]
    );

    if (restored.changes !== 1) {
      throw new AppError(
        'Order was cancelled, but stock restoration failed. Contact an administrator.',
        500
      );
    }

    return sendSuccess(res, 200, 'Order cancelled successfully.', {
      order_id: orderId,
      restored_quantity: order.quantity,
      status: 'cancelled'
    });
  } catch (err) {
    next(err);
  }
}

// Update order status (role & ownership enforced)
async function updateOrder(req, res, next) {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('Invalid order ID.', 400);
    }

    const order = await get(
      `SELECT o.*, f.user_id AS farmer_user_id
       FROM orders o
       JOIN lots l ON o.lot_id = l.id
       JOIN farmers f ON l.farmer_id = f.id
       WHERE o.id = ?`,
      [orderId]
    );
    if (!order) {
      throw new AppError('Order not found.', 404);
    }

    const { status } = req.body || {};
    if (!ORDER_STATUSES.includes(status)) {
      throw new AppError(`status must be one of: ${ORDER_STATUSES.join(', ')}.`, 400);
    }

    if (req.user.role === 'buyer') {
      if (order.buyer_id !== req.user.id) {
        throw new AppError('You can only update your own orders.', 403);
      }
      if (status !== 'cancelled' || order.status !== 'placed') {
        throw new AppError('Buyers can only cancel orders that are in "placed" status.', 403);
      }
    } else if (req.user.role === 'farmer') {
      if (order.farmer_user_id !== req.user.id) {
        throw new AppError('You can only update orders for your own lots.', 403);
      }
      if (!['confirmed', 'completed', 'cancelled'].includes(status)) {
        throw new AppError('Farmers can only set status to confirmed, completed, or cancelled.', 400);
      }
    }

    if (order.status === 'cancelled' && status !== 'cancelled') {
      throw new AppError('Cancelled orders cannot be reopened.', 409);
    }

    if (status === 'cancelled' && order.status !== 'cancelled') {
      await run(
        `UPDATE lots
         SET quantity = quantity + ?,
             status = CASE WHEN status = 'sold_out' THEN 'available' ELSE status END
         WHERE id = ?`,
        [order.quantity, order.lot_id]
      );
    }

    await run('UPDATE orders SET status = ? WHERE id = ?', [status, orderId]);
    const updatedOrder = await get(
      `SELECT o.*, u.name AS buyer_name, p.name AS produce_name, f.farm_name
       FROM orders o
       JOIN users u ON o.buyer_id = u.id
       JOIN lots l ON o.lot_id = l.id
       JOIN farmers f ON l.farmer_id = f.id
       JOIN produce_types p ON l.produce_type_id = p.id
       WHERE o.id = ?`,
      [orderId]
    );

    return sendSuccess(res, 200, 'Order updated successfully.', updatedOrder);
  } catch (err) {
    next(err);
  }
}

// Delete an order (restores stock if still active)
async function deleteOrder(req, res, next) {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError('Invalid order ID.', 400);
    }

    const order = await get('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!order) {
      throw new AppError('Order not found.', 404);
    }

    if (req.user.role === 'buyer') {
      if (order.buyer_id !== req.user.id) {
        throw new AppError('You can only delete your own orders.', 403);
      }
      if (order.status === 'completed') {
        throw new AppError('Completed orders cannot be deleted by buyers.', 409);
      }
    }

    if (order.status !== 'cancelled' && order.status !== 'completed') {
      await run(
        `UPDATE lots
         SET quantity = quantity + ?,
             status = CASE WHEN status = 'sold_out' THEN 'available' ELSE status END
         WHERE id = ?`,
        [order.quantity, order.lot_id]
      );
    }

    await run('DELETE FROM orders WHERE id = ?', [orderId]);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createOrder,
  getAllOrders,
  getOrderById,
  updateOrder,
  cancelOrder,
  deleteOrder
};
