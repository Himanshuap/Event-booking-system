const path = require('path');
const express = require('express');
const env = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const eventRoutes = require('./routes/eventRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const venueRoutes = require('./routes/venueRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const healthRoutes = require('./routes/healthRoutes');
const errorHandler = require('./middleware/errorHandler');
const httpError = require('./utils/httpError');

const app = express();
app.set('trust proxy', env.trustProxy);

// Before express.json: the webhook signature needs the raw body
app.use('/api/webhooks', webhookRoutes);

app.use(express.json({ limit: '100kb' }));

app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/venues', venueRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);

// In production Express also serves the built React app. In development Vite does it.
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
}

app.use((req, res, next) => next(httpError('Route not found', 404)));
app.use(errorHandler);

module.exports = app;
