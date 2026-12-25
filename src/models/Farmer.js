const mongoose = require('mongoose');

const farmerSchema = new mongoose.Schema(
  {
    // Reference to User document (no duplicated name/email)
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Linked user is required.'],
      unique: true,
    },
    farmName: {
      type: String,
      required: [true, 'Farm name is required.'],
      trim: true,
      minlength: [2, 'Farm name must be at least 2 characters.'],
      maxlength: [120, 'Farm name cannot exceed 120 characters.'],
    },
    district: {
      type: String,
      required: [true, 'District is required.'],
      trim: true,
      minlength: [2, 'District must be at least 2 characters.'],
    },
    village: {
      type: String,
      trim: true,
      default: null,
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required.'],
      trim: true,
      match: [/^\d{10,15}$/, 'Phone must contain 10 to 15 digits.'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Farmer', farmerSchema);
