const Order = require('../models/Order');
const Lot = require('../models/Lot');
const Farmer = require('../models/Farmer');
const { isPositiveNumber, ensureObjectId } = require('../middleware/validate');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const ORDER_STATUSES = ['placed', 'confirmed', 'completed', 'cancelled'];

function populateOrder(query) {
  return query
    .populate({
      path: 'lot',
      select: 'qualityGrade pricePerUnit farmer produceType status',
      populate: [
        { path: 'produceType', select: 'name category unit' },
        { path: 'farmer', select: 'farmName district user' },
      ],
    })
    .populate('buyer', 'name email role');
}

async function getAllOrders(req, res, next) {
  try {
    let filter = {};

    if (req.user.role === 'buyer') {
      filter = { buyer: req.user.id };
    } else if (req.user.role === 'farmer') {
      const farmer = await Farmer.findOne({ user: req.user.id }).select('_id');
      if (!farmer) {
        return sendSuccess(res, 200, 'Orders fetched successfully.', []);
      }
      const farmerLots = await Lot.find({ farmer: farmer._id }).select('_id');
      filter = { lot: { $in: farmerLots.map((l) => l._id) } };
    }

    const orders = await populateOrder(Order.find(filter).sort({ createdAt: -1 }));
    return sendSuccess(res, 200, 'Orders fetched successfully.', orders);
  } catch (err) {
    next(err);
  }
}

async function getOrderById(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'order ID');
    const order = await populateOrder(Order.findById(id));
    if (!order) {
      throw new AppError('Order not found.', 404);
    }

    const farmerUserId =
      order.lot && order.lot.farmer && order.lot.farmer.user
        ? order.lot.farmer.user.toString()
        : null;

    const isAllowed =
      req.user.role === 'admin' ||
      (req.user.role === 'buyer' && order.buyer._id.toString() === req.user.id) ||
      (req.user.role === 'farmer' && farmerUserId === req.user.id);

    if (!isAllowed) {
      throw new AppError('You do not have permission to view this order.', 403);
    }

    return sendSuccess(res, 200, 'Order fetched successfully.', order);
  } catch (err) {
    next(err);
  }
}

async function createOrder(req, res, next) {
  try {
    const { lotId, quantity } = req.body || {};
    ensureObjectId(lotId, 'lotId');

    const parsedQuantity = Number(quantity);
    if (!isPositiveNumber(parsedQuantity)) {
      throw new AppError('quantity must be a positive number.', 400);
    }

    const lot = await Lot.findById(lotId);
    if (!lot) {
      throw new AppError('Lot not found.', 404);
    }
    if (lot.status !== 'available') {
      throw new AppError(`Lot is not available for ordering (status: ${lot.status}).`, 409);
    }
    if (parsedQuantity > lot.quantity) {
      throw new AppError(
        `Insufficient stock. Available quantity is ${lot.quantity}.`,
        409
      );
    }

    const unitPrice = Number(lot.pricePerUnit);
    const totalAmount = Number((unitPrice * parsedQuantity).toFixed(2));

    const order = await Order.create({
      lot: lot._id,
      buyer: req.user.id,
      quantity: parsedQuantity,
      unitPrice,
      totalAmount,
      status: 'placed',
    });

    lot.quantity = Number((lot.quantity - parsedQuantity).toFixed(3));
    if (lot.quantity === 0) {
      lot.status = 'sold_out';
    }
    await lot.save();

    const populated = await populateOrder(Order.findById(order._id));
    return sendSuccess(res, 201, 'Order placed successfully.', populated);
  } catch (err) {
    next(err);
  }
}

async function updateOrder(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'order ID');
    const order = await populateOrder(Order.findById(id));
    if (!order) {
      throw new AppError('Order not found.', 404);
    }

    const { status } = req.body || {};
    if (!ORDER_STATUSES.includes(status)) {
      throw new AppError(`status must be one of: ${ORDER_STATUSES.join(', ')}.`, 400);
    }

    const farmerUserId =
      order.lot && order.lot.farmer && order.lot.farmer.user
        ? order.lot.farmer.user.toString()
        : null;

    if (req.user.role === 'buyer') {
      if (order.buyer._id.toString() !== req.user.id) {
        throw new AppError('You can only update your own orders.', 403);
      }
      if (status !== 'cancelled' || order.status !== 'placed') {
        throw new AppError('Buyers can only cancel orders that are in "placed" status.', 403);
      }
    } else if (req.user.role === 'farmer') {
      if (farmerUserId !== req.user.id) {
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
      const lot = await Lot.findById(order.lot._id);
      if (lot) {
        lot.quantity = Number((lot.quantity + order.quantity).toFixed(3));
        if (lot.status === 'sold_out') lot.status = 'available';
        await lot.save();
      }
    }

    order.status = status;
    await order.save();

    const updated = await populateOrder(Order.findById(order._id));
    return sendSuccess(res, 200, 'Order updated successfully.', updated);
  } catch (err) {
    next(err);
  }
}

async function deleteOrder(req, res, next) {
  try {
    const id = ensureObjectId(req.params.id, 'order ID');
    const order = await Order.findById(id);
    if (!order) {
      throw new AppError('Order not found.', 404);
    }

    if (req.user.role === 'buyer') {
      if (order.buyer.toString() !== req.user.id) {
        throw new AppError('You can only delete your own orders.', 403);
      }
      if (order.status === 'completed') {
        throw new AppError('Completed orders cannot be deleted by buyers.', 409);
      }
    }

    if (order.status !== 'cancelled' && order.status !== 'completed') {
      const lot = await Lot.findById(order.lot);
      if (lot) {
        lot.quantity = Number((lot.quantity + order.quantity).toFixed(3));
        if (lot.status === 'sold_out') lot.status = 'available';
        await lot.save();
      }
    }

    await Order.findByIdAndDelete(id);
    return res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAllOrders,
  getOrderById,
  createOrder,
  updateOrder,
  deleteOrder,
};
