'use strict';

const express = require('express');
const { Classwork, Submission, Enrollment, User, ExtensionRequest } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { loadClass, requireClassMember, isTeacherOf } = require('../middleware/classAccess');
const { toCsv } = require('../utils/csv');
const { streamTablePdf } = require('../utils/pdf');
const { schemeFor } = require('../domain/grading/GradingScheme');

const router = express.Router();
router.use(requireAuth);

const GRADED_TYPES = ['assignment', 'quiz'];
const CELL_STATUS_LABELS = {
  assigned: 'Not turned in', draft: 'Draft', reclaimed: 'Reopened',
  submitted: 'Turned in', returned: 'Graded', missing: 'Missing',
  excused: 'Excused', complete: 'Done',
};

// Build gradebook matrix for a class.
async function buildGradebook(klass) {
  const classwork = await Classwork.find({ class: klass._id, trashed: false, type: { $in: GRADED_TYPES }, state: 'published' }).sort({ dueAt: 1, createdAt: 1 }).lean();
  const enrollments = await Enrollment.find({ class: klass._id, role: 'student', status: 'active' }).populate('user', 'name email').lean();
  const students = enrollments.filter(e => e.user).map(e => e.user);
  const subs = await Submission.find({ class: klass._id }).lean();
  const subKey = (cwId, stId) => `${cwId}:${stId}`;
  const subMap = new Map(subs.map(s => [subKey(s.classwork.toString(), s.student.toString()), s]));
  const exts = await ExtensionRequest.find({ class: klass._id, status: 'approved' }).select('classwork student extendedDueAt').lean();
  const extMap = new Map();
  for (const e of exts) {
    if (!e.extendedDueAt) continue;
    const k = subKey(e.classwork.toString(), e.student.toString());
    const prev = extMap.get(k);
    if (!prev || new Date(e.extendedDueAt) > new Date(prev)) extMap.set(k, e.extendedDueAt);
  }
  const effectiveDueFor = (cw, stId) => {
    const ext = extMap.get(subKey(cw._id.toString(), stId));
    if (!ext) return cw.dueAt || null;
    if (!cw.dueAt) return ext;
    return new Date(ext) > new Date(cw.dueAt) ? ext : cw.dueAt;
  };
  const now = new Date();

  const cwIds = new Set(classwork.map(c => c._id.toString()));

  const rows = students.map(st => {
    let earned = 0;
    let possibleCounted = 0;
    const stId = st._id.toString();
    const cells = classwork.map(cw => {
      const s = subMap.get(subKey(cw._id.toString(), stId));
      const excused = !!(s && s.status === 'excused');
      const pts = s && s.grade && s.grade.points !== undefined ? s.grade.points : undefined;
      const due = effectiveDueFor(cw, stId);
      const hasGrade = typeof pts === 'number';
      const rawStatus = s ? s.status : 'assigned';
      const openStatus = !s || ['assigned', 'draft', 'reclaimed'].includes(rawStatus);
      const status = !excused && !hasGrade && openStatus && due && now > new Date(due) ? 'missing' : rawStatus;
      const isMissing = !excused && !hasGrade && status === 'missing';
      // Only graded work or truly missing (past-due) work counts toward the
      // running total; future and ungraded submissions do not drag it down.
      if (!excused && (hasGrade || isMissing)) {
        possibleCounted += cw.pointsPossible || 0;
        if (hasGrade) earned += pts;
      }
      return { classworkId: cw._id, points: pts, status, dueAt: due || null, late: s ? s.late : false, excused, pointsPossible: cw.pointsPossible };
    });
    const percent = possibleCounted ? Math.round((earned / possibleCounted) * 1000) / 10 : null;
    return { student: st, cells, earned, possibleCounted, percent };
  });

  return { classwork, rows };
}

// GET /api/classes/:classId/gradebook
router.get('/classes/:classId/gradebook', loadClass, requireClassMember, async (req, res) => {
  const teacher = await isTeacherOf(req.class, req.user);
  const { classwork, rows } = await buildGradebook(req.class);
  // STRATEGY pattern: the class grading scale decides the extra label (letter / pass-fail).
  const scale = req.class.gradingScale || 'points';
  const scheme = schemeFor(scale, 100);
  const withScale = rows.map(r => ({ ...r, scaleLabel: r.percent === null || scale === 'points' ? null : scheme.label(r.percent) }));
  // students only see their own row
  const filtered = teacher ? withScale : withScale.filter(r => r.student._id.toString() === req.user._id.toString());
  res.json({ classwork, rows: filtered, myRole: teacher ? 'teacher' : 'student', gradingScale: scale });
});

// GET /api/classes/:classId/gradebook.csv  (full export; no 200-assignment cap; includes missing/excused)
router.get('/classes/:classId/gradebook.csv', loadClass, async (req, res) => {
  if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const { classwork, rows } = await buildGradebook(req.class);
  const headers = ['Student', 'Email', ...classwork.map(c => `${c.title} (${c.pointsPossible})`), 'Total earned', 'Total possible', 'Percent'];
  const csvRows = rows.map(r => [r.student.name, r.student.email, ...r.cells.map(c => (c.excused ? 'EXCUSED' : c.points !== undefined ? c.points : (CELL_STATUS_LABELS[c.status] || 'Not turned in'))), r.earned, r.possibleCounted, r.percent !== null ? `${r.percent}%` : '']);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${(req.class.title || 'class').replace(/[^a-z0-9]+/gi, '_')}-gradebook.csv"`);
  res.send(toCsv(headers, csvRows));
});

// GET /api/classes/:classId/gradebook.pdf  (printable gradebook)
router.get('/classes/:classId/gradebook.pdf', loadClass, async (req, res) => {
  if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const { classwork, rows } = await buildGradebook(req.class);
  const shown = classwork.slice(0, 12);
  const columns = [
    { label: 'Student', width: 120 },
    ...shown.map(c => ({ label: String(c.title).slice(0, 16) })),
    { label: 'Total', width: 60 },
    { label: '%', width: 42 },
  ];
  const pdfRows = rows.map(r => [
    r.student.name,
    ...shown.map((c, i) => {
      const cell = r.cells[i];
      return cell.excused ? 'EXC' : cell.points !== undefined ? String(cell.points) : (CELL_STATUS_LABELS[cell.status] || 'Not turned in');
    }),
    r.earned + '/' + r.possibleCounted,
    r.percent !== null ? r.percent + '%' : '·',
  ]);
  streamTablePdf(res, {
    title: (req.class.title || 'Class') + ' - Gradebook',
    subtitle: [req.class.section, rows.length + ' students', classwork.length + ' assignments' + (classwork.length > 12 ? ' (first 12 shown)' : '')].filter(Boolean).join(' · '),
    columns, rows: pdfRows,
    filename: (req.class.title || 'class').replace(/[^a-z0-9]+/gi, '_') + '-gradebook.pdf',
  });
});

module.exports = router;
