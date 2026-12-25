const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    lot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lot',
      required: [true, 'Lot reference is required.'],
    },
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer reference is required.'],
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required.'],
      validate: {
        validator: (v) => v > 0,
        message: 'Quantity must be greater than 0.',
      },
    },
    // Snapshot prices at purchase time so later lot edits never alter historical orders
    unitPrice: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => v > 0,
        message: 'Unit price must be greater than 0.',
      },
    },
    totalAmount: {
      type: Number,
      required: true,
      validate: {
        validator: (v) => v > 0,
        message: 'Total amount must be greater than 0.',
      },
    },
    status: {
      type: String,
      enum: {
        values: ['placed', 'confirmed', 'completed', 'cancelled'],
        message: 'Status must be placed, confirmed, completed, or cancelled.',
      },
      default: 'placed',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
