'use strict';

const { Classwork, Enrollment, Submission, Notification } = require('../models');
const { notify } = require('./notify');

// OBSERVER use case: students assigned to work that is due within 24h get a
// reminder notification (once per day per assignment), and the notification
// centre reacts to it.
const HOUR = 3600 * 1000;
const LOOKAHEAD_HOURS = 24;
let timer = null;
let running = false;

async function sendDueReminders(now = new Date()) {
  if (running) return { sent: 0, skipped: true };
  running = true;
  try {
    const soon = new Date(now.getTime() + LOOKAHEAD_HOURS * HOUR);
    const cws = await Classwork.find({ trashed: false, state: 'published', type: { $ne: 'material' }, dueAt: { $gt: now, $lte: soon } }).lean();
    const startOfDay = new Date(now.toDateString());
    let sent = 0;

    for (const cw of cws) {
      const studentIds = cw.assignedTo && cw.assignedTo.length
        ? cw.assignedTo.map(String)
        : (await Enrollment.find({ class: cw.class, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
      if (studentIds.length === 0) continue;
      const submitted = new Set((await Submission.find({ classwork: cw._id }).select('student').lean()).map(s => s.student.toString()));
      const link = `/classes/${cw.class}/classwork/${cw._id}`;

      for (const studentId of studentIds) {
        if (submitted.has(studentId)) continue;
        // eslint-disable-next-line no-await-in-loop
        const already = await Notification.findOne({ user: studentId, link, createdAt: { $gte: startOfDay } }).lean();
        if (already) continue;
        // eslint-disable-next-line no-await-in-loop
        await notify(studentId, {
          type: 'classwork',
          title: 'Due soon: ' + cw.title,
          body: 'Due ' + new Date(cw.dueAt).toLocaleString(),
          link,
          classId: cw.class,
        });
        sent += 1;
      }
    }
    return { sent };
  } finally {
    running = false;
  }
}

// Runs every 15 minutes; unref so it never keeps the process alive in tests.
function startReminders(intervalMs = 15 * 60 * 1000) {
  if (timer) return timer;
  setTimeout(() => { sendDueReminders().catch(() => {}); }, 10 * 1000);
  timer = setInterval(() => { sendDueReminders().catch(() => {}); }, intervalMs);
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = { sendDueReminders, startReminders };
