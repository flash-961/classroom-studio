'use strict';

require('dotenv').config();
const path = require('path');

const bool = (v, d = false) => (v === undefined ? d : /^(1|true|yes|on)$/i.test(String(v)));

const config = {
  env: process.env.NODE_ENV || 'development',
  isProd: (process.env.NODE_ENV || 'development') === 'production',
  port: parseInt(process.env.PORT || '4000', 10),

  // MongoDB Atlas connection string. Example:
  //   mongodb+srv://user:pass@cluster0.abcd.mongodb.net/classroom?retryWrites=true&w=majority
  mongoUri: process.env.MONGODB_URI || process.env.MONGO_URI || '',
  mongoDbName: process.env.MONGODB_DB || 'classroom',
  // Dev-only fallback: run a local MongoDB when no Atlas URI is configured.
  // The data directory is persisted so restarts keep classes, grades, files, etc.
  useMemoryDb: bool(process.env.USE_MEMORY_DB, false),
  memoryDbPath: process.env.MEMORY_DB_PATH || path.join(__dirname, '..', '.data', 'mongodb'),

  jwtSecret: process.env.JWT_SECRET || 'dev-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  // CORS: comma-separated list of allowed origins. Empty = same-origin only.
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),

  // Uploads
  maxFileSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB || '100', 10),
  gridFsBucket: process.env.GRIDFS_BUCKET || 'files',

  // Google sign-in (OAuth). Empty client id = the button is hidden.
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    // The API key is public by design; it is needed by the Google Drive picker.
    apiKey: process.env.GOOGLE_API_KEY || '',
  },

  // HTTPS mail APIs (use these on hosts that block SMTP, e.g. Render).
  mail: {
    brevoApiKey: process.env.BREVO_API_KEY || '',
    resendApiKey: process.env.RESEND_API_KEY || '',
  },

  // Outgoing mail (signup verification codes). Without SMTP_HOST the code is
  // shown in the UI in development instead of being emailed.
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: bool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Classroom Studio <no-reply@classroom.local>',
  },

  // Seed an initial admin + demo data on startup when DB is empty.
  seedOnStart: bool(process.env.SEED_ON_START, false),
};

if (config.isProd && config.jwtSecret === 'dev-insecure-secret-change-me') {
  // eslint-disable-next-line no-console
  console.warn('[config] WARNING: JWT_SECRET is not set in production. Set a strong random secret.');
}

module.exports = config;
