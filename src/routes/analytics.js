'use strict';

const express = require('express');
const { Classwork, Submission, Enrollment, ExtensionRequest } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { loadClass, isTeacherOf, requireClassTeacher } = require('../middleware/classAccess');

const router = express.Router();
router.use(requireAuth);

// GET /api/classes/:classId/analytics  (class analytics; Google Classroom gates this behind paid tiers)
router.get('/classes/:classId/analytics', loadClass, requireClassTeacher, async (req, res) => {
  const klass = req.class;
  const teacher = await isTeacherOf(klass, req.user);
  const classwork = await Classwork.find({ class: klass._id, trashed: false, type: { $in: ['assignment', 'quiz'] }, state: 'published' }).lean();
  const studentIds = (await Enrollment.find({ class: klass._id, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const subs = await Submission.find({ class: klass._id }).lean();
  const cwIds = new Set(classwork.map(c => c._id.toString()));
  const now = new Date();
  const exts = await ExtensionRequest.find({ class: klass._id, status: 'approved' }).select('classwork student extendedDueAt').lean();
  const extMap = new Map();
  for (const e of exts) {
    if (!e.extendedDueAt) continue;
    const k = `${e.classwork}:${e.student}`;
    const prev = extMap.get(k);
    if (!prev || new Date(e.extendedDueAt) > new Date(prev)) extMap.set(k, e.extendedDueAt);
  }
  const effectiveDueFor = (cw, sid) => {
    const ext = extMap.get(`${cw._id}:${sid}`);
    if (!ext) return cw.dueAt || null;
    if (!cw.dueAt) return ext;
    return new Date(ext) > new Date(cw.dueAt) ? ext : cw.dueAt;
  };
  const isTurnedIn = (s) => !!(s && (s.status === 'submitted' || s.status === 'returned'));

  // per-assignment
  const perAssignment = classwork.map(cw => {
    const relevant = subs.filter(s => s.classwork.toString() === cw._id.toString());
    const byStudent = new Map(relevant.map(s => [String(s.student), s]));
    const turnedIn = relevant.filter(isTurnedIn).length;
    const graded = relevant.filter(s => s.grade && s.grade.points !== undefined).length;
    const late = relevant.filter(s => s.late).length;
    const gradedPts = relevant.filter(s => s.grade && typeof s.grade.points === 'number').map(s => s.grade.points);
    const avg = gradedPts.length ? Math.round((gradedPts.reduce((a, b) => a + b, 0) / gradedPts.length) * 10) / 10 : null;
    const totalPossible = cw.pointsPossible || 0;
    let expectedForCw = 0;
    let turnedInExpected = 0;
    let missing = 0;
    for (const sid of studentIds) {
      const s = byStudent.get(String(sid));
      if (s && s.status === 'excused') continue;
      const due = effectiveDueFor(cw, sid);
      const duePassed = !due || now >= new Date(due);
      const turned = isTurnedIn(s);
      // Future work is not "missing" yet; only count students once it is due
      // (or if they already turned it in early).
      if (!duePassed && !turned) continue;
      expectedForCw += 1;
      if (turned) turnedInExpected += 1;
      else if (duePassed) missing += 1;
    }
    return {
      classworkId: cw._id, title: cw.title, type: cw.type, dueAt: cw.dueAt, pointsPossible: totalPossible,
      assigned: studentIds.length, turnedIn, missing, late, graded,
      submissionRate: expectedForCw ? Math.round((turnedInExpected / expectedForCw) * 100) : null,
      averagePoints: avg, averagePercent: avg !== null && totalPossible ? Math.round((avg / totalPossible) * 1000) / 10 : null,
    };
  });

  // class-wide
  const gradedAll = subs.filter(s => cwIds.has(s.classwork.toString()) && s.grade && typeof s.grade.points === 'number');
  const classAveragePercent = gradedAll.length
    ? Math.round((gradedAll.reduce((a, s) => a + (s.grade.points / ((s.grade.pointsPossible || 1))), 0) / gradedAll.length) * 1000) / 10
    : null;

  let totalSubmissions = 0;
  let expected = 0;
  for (const cw of classwork) {
    const byStudent = new Map(subs.filter(s => s.classwork.toString() === cw._id.toString()).map(s => [String(s.student), s]));
    for (const sid of studentIds) {
      const s = byStudent.get(String(sid));
      if (s && s.status === 'excused') continue;
      const due = effectiveDueFor(cw, sid);
      const duePassed = !due || now >= new Date(due);
      const turned = isTurnedIn(s);
      if (!duePassed && !turned) continue;
      expected += 1;
      if (turned) totalSubmissions += 1;
    }
  }

  // per-student engagement summary (teacher view)
  let perStudent = [];
  if (teacher) {
    perStudent = studentIds.map(id => {
      const mine = subs.filter(s => s.student.toString() === id && cwIds.has(s.classwork.toString()));
      const turnedIn = mine.filter(s => s.status === 'submitted' || s.status === 'returned').length;
      const pts = mine.filter(s => s.grade && typeof s.grade.points === 'number');
      return { studentId: id, turnedIn, assigned: classwork.length, graded: pts.length };
    });
  }

  res.json({
    summary: {
      students: studentIds.length,
      classwork: classwork.length,
      totalSubmissions,
      expectedSubmissions: expected,
      submissionRate: expected ? Math.round((totalSubmissions / expected) * 100) : null,
      classAveragePercent,
      gradedCount: gradedAll.length,
    },
    perAssignment,
    perStudent,
    myRole: teacher ? 'teacher' : 'student',
  });
});

module.exports = router;
