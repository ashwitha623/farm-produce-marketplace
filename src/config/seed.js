const bcrypt = require('bcryptjs');
const { initDb, closeDb, run, get } = require('./db');

async function seed() {
  await initDb();

  // Sample produce types (used by lots and the mandi CSV import)
  const produceList = [
    ['Tomato', 'Vegetable', 'kg'],
    ['Onion', 'Vegetable', 'kg'],
    ['Rice', 'Grain', 'quintal'],
    ['Red Chilli', 'Spice', 'kg'],
    ['Cotton', 'Fiber', 'quintal'],
  ];

  for (const [name, category, unit] of produceList) {
    await run(
      'INSERT OR IGNORE INTO produce_types (name, category, unit) VALUES (?, ?, ?)',
      [name, category, unit]
    );
  }

  // Sample farmer user + profile
  const farmerEmail = 'farmer1@marketplace.local';
  let farmerUser = await get('SELECT id FROM users WHERE email = ?', [farmerEmail]);
  if (!farmerUser) {
    const hash = await bcrypt.hash('Farmer@123', 10);
    const created = await run(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      ['Ravi Kumar', farmerEmail, hash, 'farmer']
    );
    farmerUser = { id: created.id };
  }

  let farmer = await get('SELECT id FROM farmers WHERE user_id = ?', [farmerUser.id]);
  if (!farmer) {
    const created = await run(
      'INSERT INTO farmers (user_id, farm_name, district, village, phone) VALUES (?, ?, ?, ?, ?)',
      [farmerUser.id, 'Green Valley Farms', 'Guntur', 'Tenali', '9876543210']
    );
    farmer = { id: created.id };
  }

  // Sample buyer user
  const buyerEmail = 'buyer1@marketplace.local';
  let buyerUser = await get('SELECT id FROM users WHERE email = ?', [buyerEmail]);
  if (!buyerUser) {
    const hash = await bcrypt.hash('Buyer@123', 10);
    const created = await run(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      ['Anil Traders', buyerEmail, hash, 'buyer']
    );
    buyerUser = { id: created.id };
  }

  // Sample lots (only if none exist yet)
  const lotCount = await get('SELECT COUNT(*) AS count FROM lots');
  if (lotCount.count === 0) {
    const tomato = await get('SELECT id FROM produce_types WHERE name = ?', ['Tomato']);
    const rice = await get('SELECT id FROM produce_types WHERE name = ?', ['Rice']);

    const lot1 = await run(
      `INSERT INTO lots (farmer_id, produce_type_id, quality_grade, quantity, price_per_unit, harvest_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [farmer.id, tomato.id, 'A', 500, 28, '2026-12-20', 'available']
    );

    await run(
      `INSERT INTO lots (farmer_id, produce_type_id, quality_grade, quantity, price_per_unit, harvest_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [farmer.id, rice.id, 'B', 100, 2400, '2026-12-18', 'available']
    );

    // One completed sample order so sales statement works immediately
    await run(
      `INSERT INTO orders (lot_id, buyer_id, quantity, unit_price, total_amount, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [lot1.id, buyerUser.id, 100, 28, 2800, 'completed']
    );
  }

  console.log('Seed completed cleanly.');
  console.log('Sample logins:');
  console.log('  Farmer: farmer1@marketplace.local / Farmer@123');
  console.log('  Buyer : buyer1@marketplace.local / Buyer@123');
  console.log('  Admin : see ADMIN_EMAIL / ADMIN_PASSWORD in .env');

  await closeDb();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await closeDb();
  process.exit(1);
});
