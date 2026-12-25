const mongoose = require('mongoose');

const produceTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Produce name is required.'],
      unique: true,
      trim: true,
      minlength: [2, 'Produce name must be at least 2 characters.'],
    },
    category: {
      type: String,
      required: [true, 'Category is required.'],
      trim: true,
      minlength: [2, 'Category must be at least 2 characters.'],
    },
    unit: {
      type: String,
      enum: {
        values: ['kg', 'quintal', 'ton', 'dozen', 'bag'],
        message: 'Unit must be kg, quintal, ton, dozen, or bag.',
      },
      default: 'kg',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProduceType', produceTypeSchema);
