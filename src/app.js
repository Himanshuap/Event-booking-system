const path = require('path');
const express = require('express');
const env = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const eventRoutes = require('./routes/eventRoutes');
const venueRoutes = require('./routes/venueRoutes');
const healthRoutes = require('./routes/healthRoutes');
const errorHandler = require('./middleware/errorHandler');
const httpError = require('./utils/httpError');

const app = express();
app.set('trust proxy', env.trustProxy);

app.use(express.json({ limit: '100kb' }));

app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/venues', venueRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/bookings', bookingRoutes);

// In production Express also serves the built React app. In development Vite does it.
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
}

app.use((req, res, next) => next(httpError('Route not found', 404)));
app.use(errorHandler);

module.exports = app;
