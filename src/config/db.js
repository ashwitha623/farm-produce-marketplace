const fs = require('fs/promises');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const config = require('./env');

let db = null;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function createTables() {
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'farmer', 'buyer')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS farmers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      farm_name TEXT NOT NULL CHECK (length(trim(farm_name)) >= 2),
      district TEXT NOT NULL CHECK (length(trim(district)) >= 2),
      village TEXT,
      phone TEXT NOT NULL CHECK (length(trim(phone)) >= 10),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS produce_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) >= 2),
      category TEXT NOT NULL CHECK (length(trim(category)) >= 2),
      unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'quintal', 'ton', 'dozen', 'bag')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS lots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL,
      produce_type_id INTEGER NOT NULL,
      quality_grade TEXT NOT NULL CHECK (quality_grade IN ('A', 'B', 'C')),
      quantity REAL NOT NULL CHECK (quantity >= 0),
      price_per_unit REAL NOT NULL CHECK (price_per_unit > 0),
      harvest_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'sold_out', 'withdrawn')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE,
      FOREIGN KEY (produce_type_id) REFERENCES produce_types(id) ON DELETE RESTRICT
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lot_id INTEGER NOT NULL,
      buyer_id INTEGER NOT NULL,
      quantity REAL NOT NULL CHECK (quantity > 0),
      unit_price REAL NOT NULL CHECK (unit_price > 0),
      total_amount REAL NOT NULL CHECK (total_amount > 0),
      status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'confirmed', 'completed', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lot_id) REFERENCES lots(id) ON DELETE RESTRICT,
      FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE RESTRICT
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS reference_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      produce_type_id INTEGER NOT NULL,
      district TEXT NOT NULL CHECK (length(trim(district)) >= 2),
      price_date TEXT NOT NULL,
      min_price REAL NOT NULL CHECK (min_price > 0),
      modal_price REAL NOT NULL CHECK (modal_price > 0),
      max_price REAL NOT NULL CHECK (max_price > 0),
      CHECK (min_price <= modal_price AND modal_price <= max_price),
      UNIQUE (produce_type_id, district, price_date),
      FOREIGN KEY (produce_type_id) REFERENCES produce_types(id) ON DELETE CASCADE
    )
  `);
}

async function ensureDefaultAdmin() {
  const existing = await get('SELECT id FROM users WHERE email = ?', [config.admin.email]);
  if (existing) return;

  const passwordHash = await bcrypt.hash(config.admin.password, 10);
  await run(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [config.admin.name, config.admin.email, passwordHash, 'admin']
  );
}

async function initDb() {
  if (db) return db;

  await fs.mkdir(path.dirname(config.dbPath), { recursive: true });
  await fs.mkdir(config.paths.statementsDir, { recursive: true });
  await fs.mkdir(config.paths.logsDir, { recursive: true });

  await new Promise((resolve, reject) => {
    db = new sqlite3.Database(config.dbPath, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });

  await run('PRAGMA foreign_keys = ON');
  await createTables();
  await ensureDefaultAdmin();

  return db;
}

function closeDb() {
  return new Promise((resolve, reject) => {
    if (!db) return resolve();
    db.close((err) => {
      if (err) return reject(err);
      db = null;
      resolve();
    });
  });
}

module.exports = { initDb, closeDb, run, get, all };
