require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { globalLimiter } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { pool } = require('./config/db');
const initDatabase = require('./database/init');

const authRoutes = require('./routes/authRoutes');
const riskRoutes = require('./routes/riskRoutes');
const deviceRoutes = require('./routes/deviceRoutes');
const loginHistoryRoutes = require('./routes/loginHistoryRoutes');
const approvalRoutes = require('./routes/approvalRoutes');
const reportRoutes = require('./routes/reportRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const alertRoutes = require('./routes/alertRoutes');
const profileRoutes = require('./routes/profileRoutes');
const userRoutes = require('./routes/userRoutes');

const app = express();

// Behind a reverse proxy (Render/Heroku) Express must trust X-Forwarded-For so
// rate limiting and IP-based risk scoring see the real client IP instead of the proxy.
app.set('trust proxy', env.nodeEnv === 'production' ? 1 : 0);

app.use(helmet());
app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
app.use('/api', globalLimiter);

// Backwards compatibility: some deployed frontends call the API without the
// /api prefix (e.g. VITE_API_URL=https://...onrender.com). Route those too.
app.use((req, res, next) => {
  if (req.path && !req.path.startsWith('/api/')) {
    req.url = '/api' + req.url;
  }
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'AI Digital Identity API is healthy', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/risk', riskRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/history', loginHistoryRoutes);
app.use('/api/approval', approvalRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/users', userRoutes);

app.use(notFound);
app.use(errorHandler);

pool
  .query('SELECT NOW()')
  .then(async () => {
    console.log('[db] PostgreSQL connected');
    await initDatabase();
    app.listen(env.port, () => {
      console.log(`[server] AI Digital Identity backend running on http://localhost:${env.port}`);
    });
  })
  .catch((err) => {
    console.error('[db] Failed to connect to PostgreSQL:', err.message);
    process.exit(1);
  });

process.on('unhandledRejection', (reason) => {
  console.error('[process] Unhandled rejection:', reason);
});

module.exports = app;
