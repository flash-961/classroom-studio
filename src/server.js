'use strict';

const config = require('./config');
const { connect, disconnect } = require('./db');
const app = require('./app');

async function main() {
  await connect();

  // Speed up frequent queries on the enrollments collection.
  const Enrollment = require('./models/Enrollment');
  await Enrollment.collection.createIndex({ class: 1, role: 1, status: 1 });

  const shouldSeed = config.seedOnStart || (config.useMemoryDb || (!config.mongoUri && !config.isProd));
  if (shouldSeed) {
    try {
      const { User } = require('./models');
      const count = await User.countDocuments();
      if (config.seedOnStart || count === 0) {
        await require('./utils/seed').seed({ force: config.seedOnStart });
        console.log('[seed] auto-seed check complete');
      }
    } catch (e) { console.error('[seed] failed', e.message); }
  }

  const { isConfigured: mailConfigured } = require('./utils/mail');
  if (!mailConfigured()) {
    // eslint-disable-next-line no-console
    console.warn('[mail] SMTP not configured; signup verification codes are shown in the UI (development). Add SMTP_* to .env to email them.');
  }

  // Due-date reminder observer (students are notified 24h before work is due).
  require('./utils/reminders').startReminders();
  // Daily email digest for users who enabled it.
  require('./utils/digests').startDigests();

  const server = app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`[server] Classroom Studio listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    // eslint-disable-next-line no-console
    console.log('\n[server] shutting down...');
    server.close(async () => { await disconnect(); process.exit(0); });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(err => { console.error('[fatal]', err); process.exit(1); });
