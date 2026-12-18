'use strict';

/*
 * Creates (or promotes) an administrator in whatever database MONGODB_URI
 * points at - useful right after deploying to an empty database.
 *
 * Usage:
 *   node scripts/create-admin.js admin@school.edu "MyPassword123!" "Admin Name"
 */

const { connect, disconnect } = require('../src/db');
const { User } = require('../src/models');

(async () => {
  const [email, password, name = 'Administrator'] = process.argv.slice(2);
  if (!email || !password) {
    console.log('Usage: node scripts/create-admin.js <email> <password> [name]');
    process.exit(1);
  }
  if (String(password).length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  await connect();
  const normalized = String(email).toLowerCase().trim();
  let user = await User.findOne({ email: normalized });
  if (user) {
    user.role = 'admin';
    user.active = true;
    user.passwordHash = await User.hashPassword(String(password));
    await user.save();
    console.log('Updated existing account as admin:', normalized);
  } else {
    user = await User.create({
      name: String(name).trim(),
      email: normalized,
      passwordHash: await User.hashPassword(String(password)),
      role: 'admin',
    });
    console.log('Created admin:', normalized);
  }
  await disconnect();
  process.exit(0);
})().catch(err => { console.error('[create-admin] failed:', err.message); process.exit(1); });
