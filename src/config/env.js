const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const requiredVars = ['JWT_SECRET'];
const missing = requiredVars.filter((key) => !process.env[key]);

if (missing.length > 0) {
  throw new Error(
    `Missing required environment variable(s): ${missing.join(', ')}. Copy .env.example to .env and fill them in.`
  );
}

const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: path.resolve(__dirname, '../../', process.env.DB_PATH || './data/marketplace.sqlite'),
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  admin: {
    name: process.env.ADMIN_NAME || 'System Admin',
    email: (process.env.ADMIN_EMAIL || 'admin@marketplace.local').toLowerCase(),
    password: process.env.ADMIN_PASSWORD || 'Admin@123',
  },
  paths: {
    dataDir: path.resolve(__dirname, '../../data'),
    statementsDir: path.resolve(__dirname, '../../data/statements'),
    logsDir: path.resolve(__dirname, '../../logs'),
    errorLog: path.resolve(__dirname, '../../logs/error.log'),
  },
};

module.exports = config;
