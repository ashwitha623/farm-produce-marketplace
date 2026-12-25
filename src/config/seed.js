const bcrypt = require('bcryptjs');
const { connectDb, disconnectDb } = require('./db');
const User = require('../models/User');
const Farmer = require('../models/Farmer');
const ProduceType = require('../models/ProduceType');
const Lot = require('../models/Lot');
const Order = require('../models/Order');

async function seed() {
  await connectDb();

  const produceData = [
    { name: 'Tomato', category: 'Vegetable', unit: 'kg' },
    { name: 'Onion', category: 'Vegetable', unit: 'kg' },
    { name: 'Rice', category: 'Grain', unit: 'quintal' },
    { name: 'Red Chilli', category: 'Spice', unit: 'kg' },
    { name: 'Cotton', category: 'Fiber', unit: 'quintal' },
  ];

  for (const item of produceData) {
    await ProduceType.updateOne({ name: item.name }, { $setOnInsert: item }, { upsert: true });
  }

  let farmerUser = await User.findOne({ email: 'farmer1@marketplace.local' });
  if (!farmerUser) {
    const passwordHash = await bcrypt.hash('Farmer@123', 10);
    farmerUser = await User.create({
      name: 'Ravi Kumar',
      email: 'farmer1@marketplace.local',
      passwordHash,
      role: 'farmer',
    });
  }

  let farmer = await Farmer.findOne({ user: farmerUser._id });
  if (!farmer) {
    farmer = await Farmer.create({
      user: farmerUser._id,
      farmName: 'Green Valley Farms',
      district: 'Guntur',
      village: 'Tenali',
      phone: '9876543210',
    });
  }

  let buyerUser = await User.findOne({ email: 'buyer1@marketplace.local' });
  if (!buyerUser) {
    const passwordHash = await bcrypt.hash('Buyer@123', 10);
    buyerUser = await User.create({
      name: 'Anil Traders',
      email: 'buyer1@marketplace.local',
      passwordHash,
      role: 'buyer',
    });
  }

  const lotCount = await Lot.countDocuments();
  if (lotCount === 0) {
    const tomato = await ProduceType.findOne({ name: 'Tomato' });
    const rice = await ProduceType.findOne({ name: 'Rice' });

    const lot1 = await Lot.create({
      farmer: farmer._id,
      produceType: tomato._id,
      qualityGrade: 'A',
      quantity: 500,
      pricePerUnit: 28,
      harvestDate: '2026-12-20',
      status: 'available',
    });

    await Lot.create({
      farmer: farmer._id,
      produceType: rice._id,
      qualityGrade: 'B',
      quantity: 100,
      pricePerUnit: 2400,
      harvestDate: '2026-12-18',
      status: 'available',
    });

    await Order.create({
      lot: lot1._id,
      buyer: buyerUser._id,
      quantity: 100,
      unitPrice: 28,
      totalAmount: 2800,
      status: 'completed',
    });
  }

  console.log('MongoDB seed completed cleanly.');
  console.log('Sample logins:');
  console.log('  Farmer: farmer1@marketplace.local / Farmer@123');
  console.log('  Buyer : buyer1@marketplace.local / Buyer@123');
  console.log('  Admin : see ADMIN_EMAIL / ADMIN_PASSWORD in .env');

  await disconnectDb();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await disconnectDb();
  process.exit(1);
});
