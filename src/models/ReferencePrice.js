const mongoose = require('mongoose');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const referencePriceSchema = new mongoose.Schema(
  {
    produceType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProduceType',
      required: [true, 'Produce type reference is required.'],
    },
    district: {
      type: String,
      required: [true, 'District is required.'],
      trim: true,
      minlength: [2, 'District must be at least 2 characters.'],
    },
    priceDate: {
      type: String,
      required: [true, 'Price date is required.'],
      match: [DATE_REGEX, 'Price date must be in YYYY-MM-DD format.'],
    },
    minPrice: {
      type: Number,
      required: [true, 'minPrice is required.'],
      validate: {
        validator: (v) => v > 0,
        message: 'minPrice must be greater than 0.',
      },
    },
    modalPrice: {
      type: Number,
      required: [true, 'modalPrice is required.'],
      validate: {
        validator: (v) => v > 0,
        message: 'modalPrice must be greater than 0.',
      },
    },
    maxPrice: {
      type: Number,
      required: [true, 'maxPrice is required.'],
      validate: {
        validator: (v) => v > 0,
        message: 'maxPrice must be greater than 0.',
      },
    },
  },
  { timestamps: true }
);

referencePriceSchema.index({ produceType: 1, district: 1, priceDate: 1 }, { unique: true });

referencePriceSchema.pre('validate', function checkPriceOrder(next) {
  if (
    this.minPrice !== undefined &&
    this.modalPrice !== undefined &&
    this.maxPrice !== undefined &&
    !(this.minPrice <= this.modalPrice && this.modalPrice <= this.maxPrice)
  ) {
    this.invalidate(
      'modalPrice',
      'Prices must satisfy minPrice <= modalPrice <= maxPrice.'
    );
  }
  next();
});

module.exports = mongoose.model('ReferencePrice', referencePriceSchema);
