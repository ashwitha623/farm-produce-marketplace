const fs = require('fs/promises');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('./env');
const User = require('../models/User');

async function ensureDefaultAdmin() {
  const existing = await User.findOne({ email: config.admin.email });
  if (existing) return;

  const passwordHash = await bcrypt.hash(config.admin.password, 10);
  await User.create({
    name: config.admin.name,
    email: config.admin.email,
    passwordHash,
    role: 'admin',
  });
}

async function connectDb() {
  await fs.mkdir(config.paths.statementsDir, { recursive: true });
  await fs.mkdir(config.paths.logsDir, { recursive: true });

  await mongoose.connect(config.mongoUri);
  console.log(`MongoDB connected: ${mongoose.connection.host}`);

  await ensureDefaultAdmin();
}

async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDb, disconnectDb };
