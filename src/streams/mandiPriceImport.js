const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { Transform, Writable } = require('stream');
const { pipeline } = require('stream/promises');
const config = require('../config/env');
const ProduceType = require('../models/ProduceType');
const ReferencePrice = require('../models/ReferencePrice');
const { isValidDate, escapeRegex } = require('../middleware/validate');
const AppError = require('../utils/AppError');

const EXPECTED_HEADER = 'produce_name,district,price_date,min_price,modal_price,max_price';

class MandiPriceTransform extends Transform {
  constructor(rejectedRows) {
    super({ objectMode: true });
    this.rejectedRows = rejectedRows;
    this.remainder = '';
    this.lineNumber = 0;
    this.headerChecked = false;
  }

  _processLine(rawLine) {
    this.lineNumber += 1;
    const line = rawLine.trim();
    if (!line) return;

    if (!this.headerChecked) {
      this.headerChecked = true;
      if (line.toLowerCase().replace(/\s+/g, '') === EXPECTED_HEADER) {
        return;
      }
      this.rejectedRows.push({
        line: this.lineNumber,
        raw: line,
        reason: `Invalid header. Expected: ${EXPECTED_HEADER}`,
      });
      return;
    }

    const columns = line.split(',').map((col) => col.trim());
    if (columns.length !== 6) {
      this.rejectedRows.push({
        line: this.lineNumber,
        raw: line,
        reason: `Expected 6 columns, got ${columns.length}.`,
      });
      return;
    }

    const [produceName, district, priceDate, minRaw, modalRaw, maxRaw] = columns;
    const minPrice = Number(minRaw);
    const modalPrice = Number(modalRaw);
    const maxPrice = Number(maxRaw);

    const reasons = [];
    if (!produceName || produceName.length < 2) reasons.push('invalid produce_name');
    if (!district || district.length < 2) reasons.push('invalid district');
    if (!isValidDate(priceDate)) reasons.push('invalid price_date (use YYYY-MM-DD)');
    if (!Number.isFinite(minPrice) || minPrice <= 0) reasons.push('min_price must be > 0');
    if (!Number.isFinite(modalPrice) || modalPrice <= 0) reasons.push('modal_price must be > 0');
    if (!Number.isFinite(maxPrice) || maxPrice <= 0) reasons.push('max_price must be > 0');
    if (reasons.length === 0 && !(minPrice <= modalPrice && modalPrice <= maxPrice)) {
      reasons.push('prices must satisfy min_price <= modal_price <= max_price');
    }

    if (reasons.length > 0) {
      this.rejectedRows.push({
        line: this.lineNumber,
        raw: line,
        reason: reasons.join('; '),
      });
      return;
    }

    this.push({
      lineNumber: this.lineNumber,
      raw: line,
      produceName,
      district,
      priceDate,
      minPrice,
      modalPrice,
      maxPrice,
    });
  }

  _transform(chunk, encoding, callback) {
    try {
      const text = this.remainder + chunk.toString('utf8');
      const lines = text.split(/\r?\n/);
      this.remainder = lines.pop();

      for (const line of lines) {
        this._processLine(line);
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    try {
      if (this.remainder) {
        this._processLine(this.remainder);
        this.remainder = '';
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }
}

class MandiPriceWritable extends Writable {
  constructor(stats, rejectedRows) {
    super({ objectMode: true });
    this.stats = stats;
    this.rejectedRows = rejectedRows;
  }

  _write(record, encoding, callback) {
    (async () => {
      this.stats.processed += 1;

      const produceType = await ProduceType.findOne({
        name: { $regex: `^${escapeRegex(record.produceName)}$`, $options: 'i' },
      });

      if (!produceType) {
        this.rejectedRows.push({
          line: record.lineNumber,
          raw: record.raw,
          reason: `Unknown produce type: "${record.produceName}".`,
        });
        return;
      }

      const existing = await ReferencePrice.findOne({
        produceType: produceType._id,
        district: { $regex: `^${escapeRegex(record.district)}$`, $options: 'i' },
        priceDate: record.priceDate,
      });

      if (existing) {
        existing.district = record.district;
        existing.minPrice = record.minPrice;
        existing.modalPrice = record.modalPrice;
        existing.maxPrice = record.maxPrice;
        await existing.save();
        this.stats.updated += 1;
      } else {
        await ReferencePrice.create({
          produceType: produceType._id,
          district: record.district,
          priceDate: record.priceDate,
          minPrice: record.minPrice,
          modalPrice: record.modalPrice,
          maxPrice: record.maxPrice,
        });
        this.stats.inserted += 1;
      }
    })()
      .then(() => callback())
      .catch((err) => callback(err));
  }
}

async function writeRejectedRowsCsv(rejectedRows) {
  if (rejectedRows.length === 0) return null;

  const rejectedPath = path.join(config.paths.dataDir, 'rejected-mandi-prices.csv');
  const csvLines = ['line,reason,raw_row'];

  for (const row of rejectedRows) {
    const safeReason = `"${String(row.reason).replace(/"/g, '""')}"`;
    const safeRaw = `"${String(row.raw).replace(/"/g, '""')}"`;
    csvLines.push(`${row.line},${safeReason},${safeRaw}`);
  }

  await fsp.writeFile(rejectedPath, csvLines.join('\n') + '\n', 'utf8');
  return 'data/rejected-mandi-prices.csv';
}

function resolveSafeDataFile(inputPath) {
  const chosen = inputPath || 'data/sample-mandi-prices.csv';
  const projectRoot = path.resolve(__dirname, '../..');
  const resolved = path.resolve(projectRoot, chosen);
  const dataDir = path.resolve(config.paths.dataDir);

  if (!resolved.startsWith(dataDir + path.sep)) {
    throw new AppError('CSV file must reside inside the data/ directory.', 400);
  }

  return resolved;
}

async function importMandiPricesFromStream(readableStream) {
  const rejectedRows = [];
  const stats = { processed: 0, inserted: 0, updated: 0 };

  const transformStream = new MandiPriceTransform(rejectedRows);
  const writableStream = new MandiPriceWritable(stats, rejectedRows);

  await pipeline(readableStream, transformStream, writableStream);

  const rejectedFile = await writeRejectedRowsCsv(rejectedRows);

  return {
    processed: stats.processed,
    inserted: stats.inserted,
    updated: stats.updated,
    rejectedCount: rejectedRows.length,
    rejectedRows,
    rejectedFile,
  };
}

async function importMandiPricesFromFile(inputPath) {
  const resolvedPath = resolveSafeDataFile(inputPath);

  try {
    await fsp.access(resolvedPath);
  } catch {
    throw new AppError(`CSV file not found: ${inputPath || 'data/sample-mandi-prices.csv'}`, 404);
  }

  const fileStream = fs.createReadStream(resolvedPath);
  return importMandiPricesFromStream(fileStream);
}

module.exports = {
  importMandiPricesFromStream,
  importMandiPricesFromFile,
};
