'use strict';

const { Notification, NotificationPreference, User } = require('../models');
const { emit } = require('./events');
const { sendMail } = require('./mail');

const PREF_KEYS = new Set(['grade', 'assignment', 'comment', 'message', 'attendance', 'support', 'system']);

// Map internal notification types to the preference groups shown in settings.
function prefKey(type) {
  if (type === 'submission' || type === 'classwork' || type === 'assignment') return 'assignment';
  if (type === 'enrollment' || type === 'info' || type === 'system') return 'system';
  if (type === 'support') return 'support';
  return PREF_KEYS.has(type) ? type : 'system';
}

async function isEnabled(userId, type) {
  try {
    const p = await NotificationPreference.findOne({ user: userId }).select('types').lean();
    if (!p || !p.types) return true; // no saved preferences = everything enabled
    const value = p.types instanceof Map ? p.types.get(prefKey(type)) : p.types[prefKey(type)];
    return value !== false;
  } catch {
    return true; // preference lookup must never block a notification
  }
}

// Create an in-app notification. Real, persisted, deep-linked (addresses Google Classroom notification gaps).
async function notify(userId, { type = 'info', title, body = '', link = '', classId = null }) {
  if (!userId) return null;
  if (!(await isEnabled(userId, type))) return null; // respect the recipient's settings
  try {
    // Collapse identical notifications fired in quick succession (double
    // clicks, repeated updates) into one.
    const recent = await Notification.findOne({
      user: userId, type, title, body, link,
      createdAt: { $gte: new Date(Date.now() - 60000) },
    }).select('_id').lean();
    if (recent) return null;
    const doc = await Notification.create({ user: userId, type, title, body, link, class: classId });
    // Push instantly to every open tab/session of the recipient.
    emit(userId, {
      type: 'notification',
      notification: { _id: doc._id.toString(), type: doc.type, title: doc.title, body: doc.body, link: doc.link, read: doc.read, createdAt: doc.createdAt },
    });
    // Email delivery is opt-in: per-notification mail unless the daily digest is on.
    emailCopy(userId, doc).catch(() => {});
    return doc;
  } catch {
    return null; // notifications must never break the main action
  }
}

// Sends an email copy when the user enabled email and did not choose digest mode.
async function emailCopy(userId, doc) {
  const pref = await NotificationPreference.findOne({ user: userId }).select('email digest').lean();
  if (!pref || !pref.email || pref.digest) return;
  const user = await User.findById(userId).select('name email').lean();
  if (!user || !user.email) return;
  const base = process.env.APP_URL || '';
  const link = doc.link ? base + doc.link : '';
  await sendMail({
    to: user.email,
    subject: doc.title,
    text: `${doc.title}\n\n${doc.body || ''}${link ? '\n\n' + link : ''}`,
    html: `<p><strong>${doc.title}</strong></p>${doc.body ? `<p>${doc.body}</p>` : ''}${link ? `<p><a href="${link}">Open in Classroom Studio</a></p>` : ''}`,
  });
}

async function notifyMany(userIds, payload) {
  const ids = [...new Set((userIds || []).map(String))];
  return Promise.all(ids.map(id => notify(id, payload)));
}

module.exports = { notify, notifyMany, isEnabled };
