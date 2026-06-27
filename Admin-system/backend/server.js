require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bodyParser = require('body-parser');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 4000;
const isProduction = process.env.NODE_ENV === 'production';

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'water_monitor',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

app.use(helmet());
app.use(cors({
  origin: isProduction
    ? ['https://your-admin-domain.com']
    : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000'],
  credentials: true,
}));
app.use(bodyParser.json({ limit: '1mb' }));
app.use(bodyParser.urlencoded({ extended: false }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Too many login attempts. Try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5000,
  message: { error: 'Too many requests. Try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/admin/auth', authLimiter);
app.use('/api/admin', apiLimiter);

app.use((req, res, next) => {
  req.pool = pool;
  next();
});

app.use('/api/admin/auth', require('./routes/auth')(pool));
app.use('/api/admin/dashboard', require('./routes/dashboard')(pool));
app.use('/api/admin/devices', require('./routes/devices')(pool));
app.use('/api/admin/reports', require('./routes/reports')(pool));
app.use('/api/admin/districts', require('./routes/districts')(pool));
app.use('/api/admin/payments', require('./routes/payments')(pool));
app.use('/api/admin/settings', require('./routes/settings')(pool));
app.use('/api/admin/users', require('./routes/users')(pool));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: isProduction ? 'Internal server error' : err.message,
  });
});

async function startServer() {
  // Admin account already exists. Use admin@admin.com / admin123 to log in.

  app.listen(PORT, () => {
    console.log(`Admin System API running on http://localhost:${PORT}`);
    console.log(`Database: ${process.env.DB_NAME || 'water_monitor'}`);
  });
}

startServer();
