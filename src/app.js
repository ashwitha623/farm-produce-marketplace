const express = require('express');
const requestLogger = require('./middleware/requestLogger');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { sendSuccess } = require('./utils/response');

const authRoutes = require('./routes/authRoutes');
const farmerRoutes = require('./routes/farmerRoutes');
const produceTypeRoutes = require('./routes/produceTypeRoutes');
const lotRoutes = require('./routes/lotRoutes');
const orderRoutes = require('./routes/orderRoutes');
const referencePriceRoutes = require('./routes/referencePriceRoutes');

const app = express();

app.use(express.json());
app.use(requestLogger);

app.get('/api/health', (req, res) => {
  return sendSuccess(res, 200, 'Farm Produce Marketplace API is running.', {
    phase: 'v2-mongodb',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/farmers', farmerRoutes);
app.use('/api/produce-types', produceTypeRoutes);
app.use('/api/lots', lotRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reference-prices', referencePriceRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
