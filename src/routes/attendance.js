'use strict';

const express = require('express');
const { Attendance, Enrollment, User } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { loadClass, requireClassTeacher, requireClassMember, isTeacherOf } = require('../middleware/classAccess');
const { toCsv } = require('../utils/csv');
const { notify } = require('../utils/notify');
const { streamTablePdf } = require('../utils/pdf');

const router = express.Router();
router.use(requireAuth);

const STATUSES = ['present', 'absent', 'late', 'excused'];

function dayStart(d) {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return null;
  return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()));
}

// List sessions for a class.
router.get('/classes/:classId', loadClass, requireClassMember, async (req, res) => {
  const items = await Attendance.find({ class: req.class._id }).sort({ sessionDate: -1 }).lean();
  res.json({ items });
});

// A roster + marks for one session date.
router.get('/classes/:classId/session', loadClass, requireClassMember, async (req, res) => {
  const date = dayStart(req.query.date || new Date());
  if (!date) return res.status(400).json({ error: 'Invalid date.' });
  const session = await Attendance.findOne({ class: req.class._id, sessionDate: date }).lean();
  const studentIds = (await Enrollment.find({ class: req.class._id, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const students = await User.find({ _id: { $in: studentIds } }).select('name email avatarColor').lean();
  const marks = new Map(((session && session.records) || []).map(r => [r.student.toString(), r]));
  const roster = students.map(st => ({ student: st, status: (marks.get(st._id.toString()) || {}).status || 'present', note: (marks.get(st._id.toString()) || {}).note || '' }));
  res.json({ sessionDate: date, session: session || null, roster });
});

// Take/mark attendance for a session (teacher).
router.post('/classes/:classId', loadClass, requireClassTeacher, async (req, res) => {
  const { sessionDate, sessionLabel = '', records } = req.body || {};
  const date = dayStart(sessionDate || new Date());
  if (!date) return res.status(400).json({ error: 'Invalid sessionDate.' });
  if (!Array.isArray(records)) return res.status(400).json({ error: 'records[] is required.' });

  const clean = records
    .filter(r => r && r.student)
    .map(r => ({ student: r.student, status: STATUSES.includes(r.status) ? r.status : 'present', note: String(r.note || '') }));

  const session = await Attendance.findOneAndUpdate(
    { class: req.class._id, sessionDate: date },
    { sessionDate: date, sessionLabel: String(sessionLabel), takenBy: req.user._id, records: clean, class: req.class._id },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // notify absent/late students (reliable notification; GC has no native attendance)
  const flagged = clean.filter(r => r.status === 'absent' || r.status === 'late');
  await Promise.all(flagged.map(r => notify(r.student.toString(), { type: 'attendance', title: `Attendance: ${req.class.title}`, body: `You were marked ${r.status} on ${date.toDateString()}.`, link: `/classes/${req.class._id}/attendance`, classId: req.class._id })));

  res.status(201).json({ session });
});

// Per-student attendance summary for a class.
router.get('/classes/:classId/summary', loadClass, requireClassMember, async (req, res) => {
  const sessions = await Attendance.find({ class: req.class._id }).lean();
  const studentIds = (await Enrollment.find({ class: req.class._id, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const isSelf = !(await isTeacherOf(req.class, req.user));
  const targetIds = isSelf ? [req.user._id.toString()] : studentIds;
  const students = await User.find({ _id: { $in: targetIds } }).select('name email').lean();

  const summary = students.map(st => {
    let present = 0, absent = 0, late = 0, excused = 0;
    for (const s of sessions) {
      const rec = s.records.find(r => r.student.toString() === st._id.toString());
      if (!rec) continue;
      if (rec.status === 'present') present += 1; else if (rec.status === 'absent') absent += 1; else if (rec.status === 'late') late += 1; else if (rec.status === 'excused') excused += 1;
    }
    const total = present + absent + late + excused;
    const counted = present + absent + late; // excused marks are not held against the rate
    const rate = counted ? Math.round(((present + late) / counted) * 100) : null;
    return { student: st, present, absent, late, excused, total, attendanceRate: rate };
  });
  // One row per session so the teacher can reopen any previous day.
  const sessionList = sessions.map(s => {
    const c = { present: 0, absent: 0, late: 0, excused: 0 };
    for (const rec of s.records) if (c[rec.status] !== undefined) c[rec.status] += 1;
    return { date: s.sessionDate, ...c, total: s.records.length };
  }).sort((a, b) => new Date(b.date) - new Date(a.date));
  res.json({ sessions: sessions.length, sessionList, items: summary });
});

// CSV export (attendance report; Google Classroom has no native attendance).
router.get('/classes/:classId/attendance.csv', loadClass, requireClassTeacher, async (req, res) => {
  const sessions = await Attendance.find({ class: req.class._id }).sort({ sessionDate: 1 }).lean();
  const studentIds = (await Enrollment.find({ class: req.class._id, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const students = await User.find({ _id: { $in: studentIds } }).select('name email').lean();
  const dates = sessions.map(s => s.sessionDate.toISOString().slice(0, 10));
  const headers = ['Student', 'Email', ...dates, 'Present', 'Absent', 'Late', 'Excused'];
  const rows = students.map(st => {
    const cells = [st.name, st.email];
    let present = 0, absent = 0, late = 0, excused = 0;
    for (const s of sessions) {
      const rec = s.records.find(r => r.student.toString() === st._id.toString());
      const status = rec ? rec.status : '';
      cells.push(status);
      if (status === 'present') present += 1; else if (status === 'absent') absent += 1; else if (status === 'late') late += 1; else if (status === 'excused') excused += 1;
    }
    cells.push(present, absent, late, excused);
    return cells;
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${(req.class.title || 'class').replace(/[^a-z0-9]+/gi, '_')}-attendance.csv"`);
  res.send(toCsv(headers, rows));
});

// Printable attendance report (PDF).
router.get('/classes/:classId/attendance.pdf', loadClass, requireClassTeacher, async (req, res) => {
  const sessions = await Attendance.find({ class: req.class._id }).sort({ sessionDate: 1 }).lean();
  const studentIds = (await Enrollment.find({ class: req.class._id, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const students = await User.find({ _id: { $in: studentIds } }).select('name').sort({ name: 1 }).lean();
  const rows = students.map(st => {
    let present = 0, absent = 0, late = 0, excused = 0;
    for (const s of sessions) {
      const rec = s.records.find(r => r.student.toString() === st._id.toString());
      const status = rec ? rec.status : '';
      if (status === 'present') present += 1; else if (status === 'absent') absent += 1; else if (status === 'late') late += 1; else if (status === 'excused') excused += 1;
    }
    const counted = present + absent + late;
    return [st.name, present, absent, late, excused, counted ? Math.round(((present + late) / counted) * 100) + '%' : '·'];
  });
  streamTablePdf(res, {
    title: (req.class.title || 'Class') + ' - Attendance',
    subtitle: `${sessions.length} sessions · ${students.length} students`,
    columns: [{ label: 'Student', width: 300 }, { label: 'Present', width: 90 }, { label: 'Absent', width: 90 }, { label: 'Late', width: 90 }, { label: 'Excused', width: 90 }, { label: 'Rate', width: 80 }],
    rows,
    filename: (req.class.title || 'class').replace(/[^a-z0-9]+/gi, '_') + '-attendance.pdf',
  });
});

module.exports = router;
