'use strict';

const { NotificationPreference, Notification, User } = require('../models');
const { sendMail } = require('./mail');

// Sends at most one summary email per day to users who enabled email + digest.
let timer = null;
let running = false;

async function sendDigests(now = new Date()) {
  if (running) return { sent: 0, skipped: true };
  running = true;
  try {
    const startOfDay = new Date(now.toDateString());
    const prefs = await NotificationPreference.find({ email: true, digest: true }).lean();
    let sent = 0;
    for (const pref of prefs) {
      if (pref.lastDigestAt && new Date(pref.lastDigestAt) >= startOfDay) continue;
      // eslint-disable-next-line no-await-in-loop
      const items = await Notification.find({ user: pref.user, createdAt: { $gte: new Date(now.getTime() - 864e5) } }).sort({ createdAt: -1 }).limit(20).lean();
      if (items.length === 0) continue;
      // eslint-disable-next-line no-await-in-loop
      const user = await User.findById(pref.user).select('name email').lean();
      if (!user || !user.email) continue;
      const listing = items.map(i => '- ' + i.title + (i.body ? ': ' + i.body : '')).join('\n');
      // eslint-disable-next-line no-await-in-loop
      const result = await sendMail({
        to: user.email,
        subject: 'Your Classroom Studio daily summary',
        text: `Hi ${user.name},\n\nHere is what happened in the last day:\n\n${listing}\n\nOpen Classroom Studio to catch up.`,
        html: `<p>Hi ${user.name},</p><p>Here is what happened in the last day:</p><ul>${items.map(i => `<li><strong>${i.title}</strong>${i.body ? ' - ' + i.body : ''}</li>`).join('')}</ul><p>Open Classroom Studio to catch up.</p>`,
      });
      if (result.sent) {
        // eslint-disable-next-line no-await-in-loop
        await NotificationPreference.updateOne({ _id: pref._id }, { lastDigestAt: new Date() });
        sent += 1;
      }
    }
    return { sent };
  } finally {
    running = false;
  }
}

function startDigests(intervalMs = 60 * 60 * 1000) {
  if (timer) return timer;
  timer = setInterval(() => { sendDigests().catch(() => {}); }, intervalMs);
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = { sendDigests, startDigests };
