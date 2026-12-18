'use strict';

const express = require('express');
const { Classwork, Submission, Enrollment } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { loadClass, isTeacherOf } = require('../middleware/classAccess');

const router = express.Router();
router.use(requireAuth);

// GET /api/classes/:classId/analytics  (class analytics; Google Classroom gates this behind paid tiers)
router.get('/classes/:classId/analytics', loadClass, async (req, res) => {
  const klass = req.class;
  const teacher = await isTeacherOf(klass, req.user);
  const classwork = await Classwork.find({ class: klass._id, trashed: false, type: { $in: ['assignment', 'quiz'] }, state: 'published' }).lean();
  const studentIds = (await Enrollment.find({ class: klass._id, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const subs = await Submission.find({ class: klass._id }).lean();
  const cwIds = new Set(classwork.map(c => c._id.toString()));

  // per-assignment
  const perAssignment = classwork.map(cw => {
    const relevant = subs.filter(s => s.classwork.toString() === cw._id.toString());
    const turnedIn = relevant.filter(s => s.status === 'submitted' || s.status === 'returned').length;
    const graded = relevant.filter(s => s.grade && s.grade.points !== undefined).length;
    const late = relevant.filter(s => s.late).length;
    const gradedPts = relevant.filter(s => s.grade && typeof s.grade.points === 'number').map(s => s.grade.points);
    const avg = gradedPts.length ? Math.round((gradedPts.reduce((a, b) => a + b, 0) / gradedPts.length) * 10) / 10 : null;
    const totalPossible = cw.pointsPossible || 0;
    return {
      classworkId: cw._id, title: cw.title, type: cw.type, dueAt: cw.dueAt, pointsPossible: totalPossible,
      assigned: studentIds.length, turnedIn, missing: Math.max(0, studentIds.length - turnedIn), late, graded,
      submissionRate: studentIds.length ? Math.round((turnedIn / studentIds.length) * 100) : null,
      averagePoints: avg, averagePercent: avg !== null && totalPossible ? Math.round((avg / totalPossible) * 1000) / 10 : null,
    };
  });

  // class-wide
  const gradedAll = subs.filter(s => cwIds.has(s.classwork.toString()) && s.grade && typeof s.grade.points === 'number');
  const classAveragePercent = gradedAll.length
    ? Math.round((gradedAll.reduce((a, s) => a + (s.grade.points / ((s.grade.pointsPossible || 1))), 0) / gradedAll.length) * 1000) / 10
    : null;

  const totalSubmissions = subs.filter(s => cwIds.has(s.classwork.toString()) && (s.status === 'submitted' || s.status === 'returned')).length;
  const expected = classwork.length * studentIds.length;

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
