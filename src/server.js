const config = require('./config/env');
const { initDb, closeDb } = require('./config/db');
const app = require('./app');

async function startServer() {
  await initDb();

  const server = app.listen(config.port, () => {
    console.log(`Server running on http://localhost:${config.port} (Phase 1: SQLite)`);
  });

  const shutdown = async () => {
    console.log('\nShutting down gracefully...');
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
