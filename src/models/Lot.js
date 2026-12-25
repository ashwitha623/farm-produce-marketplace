const mongoose = require('mongoose');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const lotSchema = new mongoose.Schema(
  {
    // Referenced relationships (normalized, populated on reads)
    farmer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Farmer',
      required: [true, 'Farmer reference is required.'],
    },
    produceType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProduceType',
      required: [true, 'Produce type reference is required.'],
    },
    qualityGrade: {
      type: String,
      required: [true, 'Quality grade is required.'],
      uppercase: true,
      enum: {
        values: ['A', 'B', 'C'],
        message: 'Quality grade must be A, B, or C.',
      },
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required.'],
      min: [0, 'Quantity cannot be negative.'],
    },
    pricePerUnit: {
      type: Number,
      required: [true, 'Price per unit is required.'],
      validate: {
        validator: (v) => v > 0,
        message: 'Price per unit must be greater than 0.',
      },
    },
    harvestDate: {
      type: String,
      required: [true, 'Harvest date is required.'],
      match: [DATE_REGEX, 'Harvest date must be in YYYY-MM-DD format.'],
    },
    status: {
      type: String,
      enum: {
        values: ['available', 'sold_out', 'withdrawn'],
        message: 'Status must be available, sold_out, or withdrawn.',
      },
      default: 'available',
    },
  },
  { timestamps: true }
);

lotSchema.index({ produceType: 1, qualityGrade: 1, pricePerUnit: 1 });
lotSchema.index({ farmer: 1 });

module.exports = mongoose.model('Lot', lotSchema);
