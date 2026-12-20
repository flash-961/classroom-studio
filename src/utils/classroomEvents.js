'use strict';

const { Enrollment } = require('../models');
const AccountFactory = require('../domain/accounts/AccountFactory');
const ClassRoomSubject = require('../domain/observer/ClassRoomSubject');
const StudentObserver = require('../domain/observer/StudentObserver');
const TeacherObserver = require('../domain/observer/TeacherObserver');
const { notify } = require('./notify');

// Build a ClassRoomSubject with every enrolled student and teacher attached.
async function subjectForClass(klass) {
  const [students, teachers] = await Promise.all([
    Enrollment.find({ class: klass._id, role: 'student', status: 'active' }).populate('user', 'name email school role').select('user').lean(),
    Enrollment.find({ class: klass._id, role: 'teacher', status: 'active' }).populate('user', 'name email school role').select('user').lean(),
  ]);
  const subject = new ClassRoomSubject({ classId: String(klass._id), title: klass.title });
  for (const e of students) if (e.user) subject.attach(new StudentObserver(AccountFactory.fromUser(e.user)));
  for (const e of teachers) if (e.user) subject.attach(new TeacherObserver(AccountFactory.fromUser(e.user)));
  return subject;
}

/*
 * OBSERVER pattern in action: the class room is the subject, students and
 * teachers are the observers. Their update() payloads become real persisted
 * notifications (and the SSE push happens inside notify()).
 */
async function dispatchClassEvent(klass, event) {
  const subject = await subjectForClass(klass);
  const payloads = subject.notifyObservers(event).flat().filter(Boolean);
  const seen = new Set();
  const unique = payloads.filter((p) => {
    const key = p.user + '|' + p.title;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  await Promise.all(unique.map(({ user, ...body }) => notify(user, body)));
  return unique;
}

module.exports = { subjectForClass, dispatchClassEvent };
