'use strict';

require('express-async-errors');

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const path = require('path');

const config = require('./config');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const classRoutes = require('./routes/classes');
const classworkRoutes = require('./routes/classwork');
const classScopedClasswork = require('./routes/classwork').classScoped;
const submissionRoutes = require('./routes/submissions');
const fileRoutes = require('./routes/files');
const attendanceRoutes = require('./routes/attendance');
const messageRoutes = require('./routes/messages');
const notificationRoutes = require('./routes/notifications');
const gradebookRoutes = require('./routes/gradebook');
const analyticsRoutes = require('./routes/analytics');
const calendarRoutes = require('./routes/calendar');
const commentRoutes = require('./routes/comments');
const groupRoutes = require('./routes/groups');
const extrasRoutes = require('./routes/extras');
const eventsRoutes = require('./routes/events');
const adminRoutes = require('./routes/admin');
const dashboardRoutes = require('./routes/dashboard');
const supportRoutes = require('./routes/support');
const { getPublicSettings } = require('./utils/settings');

const app = express();

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(compression());
app.use(morgan(config.isProd ? 'combined' : 'dev', {
  // SSE stream carries the JWT in its query string; never log that URL.
  skip: req => (req.originalUrl || '').startsWith('/api/events'),
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// CORS
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // same-origin / curl
    if (config.corsOrigins.length === 0) return cb(null, true);
    return cb(null, config.corsOrigins.includes(origin));
  },
  credentials: true,
}));

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString(), db: require('mongoose').connection.readyState }));

// Public workspace settings (branding, announcement, registration flags).
app.get('/api/public-settings', async (req, res) => {
  try {
    // googleClientId lets the sign-in page show the "Continue with Google" button.
    res.json({ settings: { ...(await getPublicSettings()), googleClientId: config.google.clientId, googleApiKey: config.google.apiKey } });
  } catch { res.json({ settings: {} }); }
});

// Public profile photo (an <img> tag cannot send auth headers).
app.get('/api/avatars/:userId', async (req, res) => {
  try {
    const { User, Upload } = require('./models');
    const { getBucket } = require('./db');
    const user = await User.findById(req.params.userId).select('avatarUpload').lean();
    if (!user || !user.avatarUpload) return res.status(404).end();
    const up = await Upload.findById(user.avatarUpload).lean();
    if (!up) return res.status(404).end();
    res.setHeader('Content-Type', up.mimeType || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=300');
    getBucket().openDownloadStream(up.gridFsId).on('error', () => res.end()).pipe(res);
  } catch { res.status(404).end(); }
});

// SSE must be mounted before any /api router that applies requireAuth globally,
// because EventSource authenticates with a query token rather than a header.
app.use('/api/events', eventsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/me', dashboardRoutes);
app.use('/api/support', supportRoutes);

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/classes/:classId/classwork', classScopedClasswork);
app.use('/api/classwork', classworkRoutes);
app.use('/api/quiz', require('./routes/quizGenerate'));
app.use('/api/assistant', require('./routes/assistant'));
app.use('/api', submissionRoutes); // /api/classwork/:id/submit etc + /api/submissions/...
app.use('/api/files', fileRoutes);
app.use('/api/attendance', attendanceRoutes); // routes are /api/attendance/classes/:classId
app.use('/api/messages', messageRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api', gradebookRoutes);
app.use('/api', analyticsRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api', commentRoutes);
app.use('/api/classes/:classId/groups', groupRoutes);
app.use('/api', extrasRoutes);

// 404 for unknown API routes
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---- Static frontend ----
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir, {
  etag: true,
  maxAge: '7d',
  // App code must revalidate (304s are cheap); images can be cached for long.
  setHeaders: (res, filePath) => { if (/\.(html|js|css|webmanifest|txt|xml)$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache'); },
}));

// SPA fallback (non-API GETs) -> index.html
app.get(/^(?!\/api\/).*/, (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

// ---- Error handler ----
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // multer errors
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `File too large. Max ${config.maxFileSizeMb} MB.` });
  if (err && err.name === 'MulterError') return res.status(400).json({ error: err.message });
  // mongoose cast errors
  if (err && err.name === 'CastError') return res.status(400).json({ error: 'Invalid id.' });
  if (err && err.name === 'ValidationError') return res.status(400).json({ error: err.message });
  // eslint-disable-next-line no-console
  console.error('[error]', err && err.stack ? err.stack : err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ error: config.isProd ? 'Internal server error.' : (err.message || 'Internal server error.') });
});

module.exports = app;
