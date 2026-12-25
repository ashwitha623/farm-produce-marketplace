const fs = require('fs/promises');
const config = require('../config/env');

async function logErrorToFile(err, req = null) {
  try {
    await fs.mkdir(config.paths.logsDir, { recursive: true });

    const timestamp = new Date().toISOString();
    const requestInfo = req ? `${req.method} ${req.originalUrl}` : 'SYSTEM';
    const status = err.statusCode || 500;
    const entry = [
      `[${timestamp}] ${status} ${requestInfo}`,
      `Message: ${err.message}`,
      err.stack ? `Stack: ${err.stack}` : '',
      '---',
    ]
      .filter(Boolean)
      .join('\n') + '\n';

    await fs.appendFile(config.paths.errorLog, entry, 'utf8');
  } catch (logErr) {
    console.error('Failed to write error log:', logErr.message);
  }
}

module.exports = { logErrorToFile };
