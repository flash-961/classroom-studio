'use strict';

const express = require('express');
const { Submission, Classwork, Class, Enrollment, User, ExtensionRequest } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { isTeacherOf } = require('../middleware/classAccess');
const { array } = require('../middleware/upload');
const { storeUpload } = require('../utils/files');
const { notify } = require('../utils/notify');
const { emit } = require('../utils/events');
const { dispatchClassEvent } = require('../utils/classroomEvents');
const { toCsv } = require('../utils/csv');
const { streamTablePdf } = require('../utils/pdf');
const { penaltyFor } = require('../domain/grading/LatePenaltyPolicy');
const { gradeQuiz } = require('../utils/quiz');
const AccountFactory = require('../domain/accounts/AccountFactory');
const GradedSubmission = require('../domain/submissions/Submission');

const router = express.Router();
router.use(requireAuth);

// ---------- helpers ----------
async function loadClasswork(req, res, next) {
  try {
    const cw = await Classwork.findById(req.params.classworkId || req.params.id);
    if (!cw || cw.trashed) return res.status(404).json({ error: 'Classwork not found.' });
    req.classwork = cw;
    req.class = await Class.findById(cw.class);
    return next();
  } catch (err) { return next(err); }
}

function canSubmit(cw, now = new Date(), dueAt = cw.dueAt) {
  if (cw.type === 'material' || cw.type === 'announcement') return { ok: false, error: 'This item does not accept submissions.' };
  if (cw.closeSubmissionsAt && now > cw.closeSubmissionsAt) return { ok: false, error: 'Submissions are closed for this assignment.' };
  // Hard due-date cutoff: approved extensions change dueAt for that student.
  if (dueAt && now > dueAt) return { ok: false, error: 'The due date has passed. This work can no longer be turned in.' };
  return { ok: true };
}

// Effective due date for a student given approved extension requests.
function dueFromExtension(cw, extendedDueAt) {
  if (!extendedDueAt) return cw.dueAt || null;
  if (!cw.dueAt) return extendedDueAt;
  return new Date(extendedDueAt) > new Date(cw.dueAt) ? extendedDueAt : cw.dueAt;
}

function rosterStatus(cw, studentId, sub, extByStudent, now = new Date()) {
  const due = dueFromExtension(cw, extByStudent.get(String(studentId)));
  const open = !sub || ['assigned', 'draft', 'reclaimed'].includes(sub.status);
  if (open && due && now > new Date(due)) return 'missing';
  return sub ? sub.status : 'assigned';
}

async function upsertSubmission(cw, studentId) {
  let sub = await Submission.findOne({ classwork: cw._id, student: studentId });
  if (!sub) sub = await Submission.create({ classwork: cw._id, class: cw.class, student: studentId, status: 'assigned' });
  return sub;
}

async function teacherIdsOf(classId, excludeId) {
  const enr = await Enrollment.find({ class: classId, role: 'teacher', status: 'active' }).select('user').lean();
  const ids = enr.map(e => e.user.toString());
  const klass = await Class.findById(classId).select('owner').lean();
  if (klass) ids.push(klass.owner.toString());
  return [...new Set(ids)].filter(id => id !== String(excludeId));
}

// Due date that applies to one student (an approved extension may extend it).
async function dueAtFor(cw, studentId) {
  return ExtensionRequest.effectiveDueAt(cw._id, studentId, cw.dueAt);
}

function isAssigned(cw, studentId) {
  if (!cw.assignedTo || cw.assignedTo.length === 0) return true;
  return cw.assignedTo.some(id => id.toString() === studentId.toString());
}

// ---------- STUDENT ----------

// GET /api/classwork/:classworkId/my-submission
router.get('/classwork/:classworkId/my-submission', loadClasswork, async (req, res) => {
  const sub = await Submission.findOne({ classwork: req.classwork._id, student: req.user._id }).lean();
  res.json({ submission: sub });
});

// POST /api/classwork/:classworkId/submit  (multipart; fields text, links(JSON or repeated), files)
router.post('/classwork/:classworkId/submit', loadClasswork, array('files', 20), async (req, res) => {
  const cw = req.classwork;
  const teacher = await isTeacherOf(req.class, req.user);
  if (teacher) return res.status(403).json({ error: 'Teachers do not submit work.' });
  if (!isAssigned(cw, req.user._id)) return res.status(403).json({ error: 'This assignment is not assigned to you.' });
  const effectiveDue = await dueAtFor(cw, req.user._id);
  const gate = canSubmit(cw, new Date(), effectiveDue);
  if (!gate.ok) return res.status(400).json({ error: gate.error });

  const sub = await upsertSubmission(cw, req.user._id);
  if (sub.status === 'excused') return res.status(400).json({ error: 'You are excused from this assignment.' });

  // content
  const { text = '', links } = req.body || {};
  if (text !== undefined) sub.text = String(text).slice(0, 50000);
  if (links !== undefined) {
    let parsed = links;
    if (typeof links === 'string') { try { parsed = JSON.parse(links); } catch { parsed = links.split(',').map(s => s.trim()); } }
    sub.links = Array.isArray(parsed) ? parsed.filter(Boolean).map(String) : [];
  }

  // files - resubmitting the same file must not append it again
  for (const f of (req.files || [])) {
    const dup = sub.files.some(x => x.name === f.originalname && Number(x.size) === Number(f.size));
    if (dup) continue;
    // eslint-disable-next-line no-await-in-loop
    const upload = await storeUpload({ buffer: f.buffer, filename: f.originalname, mimeType: f.mimetype, uploader: req.user._id, classId: cw.class, context: 'submission' });
    sub.files.push({ upload: upload._id, name: upload.filename, mimeType: upload.mimeType, size: upload.size });
  }

  const now = new Date();
  sub.status = 'submitted';
  sub.submittedAt = now;
  sub.late = !!(effectiveDue && now > effectiveDue);
  await sub.save();

  // OBSERVER pattern: teachers watching this class room learn about it.
  await dispatchClassEvent(req.class, {
    type: 'submission.created',
    actorId: String(req.user._id),
    audience: ['teacher'],
    studentName: req.user.name,
    title: cw.title,
    late: sub.late,
    link: `/classes/${cw.class}/classwork/${cw._id}/submissions`,
  });

  res.status(201).json({ submission: sub });
});

// PATCH /api/submissions/:id  (student edits own ungraded submission; or teacher edits)
router.patch('/submissions/:id', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const cw = await Classwork.findById(sub.classwork);
  const klass = await Class.findById(sub.class);
  const teacher = await isTeacherOf(klass, req.user);
  const isOwn = sub.student.toString() === req.user._id.toString();
  if (!teacher && !isOwn) return res.status(403).json({ error: 'Not allowed.' });
  if (!teacher && (sub.status === 'returned' || sub.grade.points !== undefined)) return res.status(400).json({ error: 'Cannot edit a graded submission; ask your teacher to reclaim it.' });
  if (!teacher) {
    const due = await dueAtFor(cw, req.user._id);
    if (due && new Date() > due) return res.status(400).json({ error: 'The due date has passed. This work can no longer be edited or turned in.' });
  }

  if (req.body.text !== undefined) sub.text = String(req.body.text).slice(0, 50000);
  if (req.body.links !== undefined) sub.links = Array.isArray(req.body.links) ? req.body.links.map(String) : [];
  await sub.save();
  res.json({ submission: sub });
});

// POST /api/submissions/:id/unsubmit
router.post('/submissions/:id/unsubmit', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  if (sub.student.toString() !== req.user._id.toString()) return res.status(403).json({ error: 'Not allowed.' });
  if (sub.status === 'returned' || sub.grade.points !== undefined) return res.status(400).json({ error: 'Cannot unsubmit a graded assignment.' });
  const cw = await Classwork.findById(sub.classwork);
  if (cw) {
    const due = await dueAtFor(cw, req.user._id);
    if (due && new Date() > due) return res.status(400).json({ error: 'The due date has passed. This work can no longer be changed.' });
  }
  sub.status = 'assigned'; sub.submittedAt = undefined; sub.late = false;
  await sub.save();
  res.json({ submission: sub });
});

// POST /api/classwork/:classworkId/mark-done  (materials: create the record if needed)
router.post('/classwork/:classworkId/mark-done', loadClasswork, async (req, res) => {
  const cw = req.classwork;
  if (cw.type !== 'material') return res.status(400).json({ error: 'Mark as done is only available for material classwork.' });
  if (await isTeacherOf(req.class, req.user)) return res.status(403).json({ error: 'Teachers do not mark materials done.' });
  const sub = await upsertSubmission(cw, req.user._id);
  sub.status = 'submitted';
  sub.markedDoneAt = new Date();
  sub.submittedAt = new Date();
  const dueAt = await dueAtFor(cw, req.user._id);
  sub.late = !!(dueAt && sub.submittedAt > dueAt);
  await sub.save();
  res.json({ submission: sub });
});

// Remove an uploaded file from own submission
router.delete('/submissions/:id/files/:fileId', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  if (sub.student.toString() !== req.user._id.toString()) return res.status(403).json({ error: 'Not allowed.' });
  if (sub.status === 'returned' || sub.grade.points !== undefined) return res.status(400).json({ error: 'Cannot edit a graded submission.' });
  if (sub.status !== 'assigned') return res.status(400).json({ error: 'Unsubmit this work before removing a file.' });
  const cw = await Classwork.findById(sub.classwork);
  if (cw) {
    const due = await dueAtFor(cw, req.user._id);
    if (due && new Date() > due) return res.status(400).json({ error: 'The due date has passed. This work can no longer be changed.' });
  }
  const file = sub.files.find(f => f._id.toString() === req.params.fileId);
  if (!file) return res.status(404).json({ error: 'File not found in this submission.' });
  sub.files = sub.files.filter(f => f._id.toString() !== req.params.fileId);
  await sub.save();
  res.json({ submission: sub });
});

// ---------- Request Extension (use case extends Submit Assignment) ----------
// POST /api/classwork/:classworkId/extension-requests  { reason, requestedDueAt }
router.post('/classwork/:classworkId/extension-requests', loadClasswork, async (req, res) => {
  const cw = req.classwork;
  if (await isTeacherOf(req.class, req.user)) return res.status(403).json({ error: 'Only students request extensions.' });
  if (!cw.dueAt) return res.status(400).json({ error: 'This assignment has no due date.' });
  if (!isAssigned(cw, req.user._id)) return res.status(403).json({ error: 'Not assigned.' });
  const pending = await ExtensionRequest.findOne({ classwork: cw._id, student: req.user._id, status: 'pending' });
  if (pending) return res.status(400).json({ error: 'You already have a pending extension request.' });
  const { reason = '', requestedDueAt } = req.body || {};
  const request = await ExtensionRequest.create({
    classwork: cw._id, class: cw.class, student: req.user._id,
    reason: String(reason).slice(0, 2000),
    requestedDueAt: requestedDueAt ? new Date(requestedDueAt) : undefined,
  });
  const teachers = await teacherIdsOf(cw.class, req.user._id);
  await Promise.all(teachers.map(t => notify(t, { type: 'assignment', title: `${req.user.name} requested an extension`, body: cw.title + (reason ? ' - ' + String(reason).slice(0, 100) : ''), link: `/classes/${cw.class}/classwork/${cw._id}/submissions`, classId: cw.class })));
  res.status(201).json({ request });
});

// GET /api/classwork/:classworkId/extension-requests  (teacher: everyone; student: own)
router.get('/classwork/:classworkId/extension-requests', loadClasswork, async (req, res) => {
  const teacher = await isTeacherOf(req.class, req.user);
  const filter = { classwork: req.classwork._id };
  if (!teacher) filter.student = req.user._id;
  const items = await ExtensionRequest.find(filter).populate('student', 'name email').sort({ createdAt: -1 }).lean();
  res.json({ items, dueAt: req.classwork.dueAt, effectiveDueAt: await dueAtFor(req.classwork, req.user._id) });
});

// PATCH /api/extension-requests/:id  { status: 'approved'|'denied', extendedDueAt, teacherNote }
router.patch('/extension-requests/:id', async (req, res) => {
  const request = await ExtensionRequest.findById(req.params.id);
  if (!request) return res.status(404).json({ error: 'Extension request not found.' });
  const klass = await Class.findById(request.class);
  if (!klass || !(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const { status, extendedDueAt, teacherNote } = req.body || {};
  if (!['approved', 'denied'].includes(status)) return res.status(400).json({ error: 'status must be approved or denied.' });
  const cw = await Classwork.findById(request.classwork);
  request.status = status;
  request.teacherNote = String(teacherNote || '').slice(0, 2000);
  request.decidedBy = req.user._id;
  request.decidedAt = new Date();
  if (status === 'approved') {
    const requestedIsLater = request.requestedDueAt && cw && cw.dueAt && request.requestedDueAt > cw.dueAt;
    const fallback = requestedIsLater ? request.requestedDueAt : new Date(((cw && cw.dueAt) || new Date()).getTime() + 7 * 864e5);
    request.extendedDueAt = extendedDueAt ? new Date(extendedDueAt) : fallback;
  } else {
    request.extendedDueAt = undefined;
  }
  await request.save();
  await notify(request.student, {
    type: 'assignment',
    title: `${status === 'approved' ? 'Extension approved' : 'Extension denied'}: ${cw ? cw.title : 'assignment'}`,
    body: status === 'approved' && request.extendedDueAt ? `New due date ${new Date(request.extendedDueAt).toLocaleString()}` : (request.teacherNote || ''),
    link: cw ? `/classes/${request.class}/classwork/${request.classwork}` : '',
    classId: request.class,
  });
  res.json({ request });
});

// ---------- QUIZ (native; Google Classroom defers to Google Forms) ----------
// POST /api/classwork/:classworkId/quiz-attempts  { answers: [{ questionId, answerText, selectedOptionIds }] }
router.post('/classwork/:classworkId/quiz-attempts', loadClasswork, async (req, res) => {
  const cw = req.classwork;
  if (cw.type !== 'quiz') return res.status(400).json({ error: 'This classwork is not a quiz.' });
  const teacher = await isTeacherOf(req.class, req.user);
  if (teacher) return res.status(403).json({ error: 'Teachers do not take quizzes.' });
  if (!isAssigned(cw, req.user._id)) return res.status(403).json({ error: 'Not assigned.' });
  const effectiveDue = await dueAtFor(cw, req.user._id);
  const gate = canSubmit(cw, new Date(), effectiveDue);
  if (!gate.ok) return res.status(400).json({ error: gate.error });

  const sub = await upsertSubmission(cw, req.user._id);
  if (!sub.quizStartedAt) return res.status(400).json({ error: 'Start the quiz before submitting answers.' });
  if (sub.status === 'submitted' || sub.status === 'returned') {
    return res.status(200).json({ submission: sub, result: { alreadySubmitted: true } });
  }
  const snapshot = sub.quizSnapshot && sub.quizSnapshot.length ? sub.quizSnapshot : (cw.quiz && cw.quiz.questions) || [];
  const expired = cw.quiz && cw.quiz.timeLimitMinutes > 0
    ? Date.now() > new Date(sub.quizStartedAt).getTime() + cw.quiz.timeLimitMinutes * 60000
    : false;
  const { answers } = req.body || {};
  const result = gradeQuiz(snapshot, answers);
  sub.quizAnswers = result.answers;
  sub.status = 'submitted';
  sub.submittedAt = new Date();
  sub.late = !!(effectiveDue && sub.submittedAt > effectiveDue);
  sub.grade.draftPoints = result.autoScore;
  sub.grade.pointsPossible = result.maxScore;
  sub.grade.points = result.autoScore;
  sub.status = 'returned';
  sub.grade.returnedAt = new Date();
  sub.grade.history.push({ points: result.autoScore, feedback: expired ? 'Auto-submitted (time expired)' : 'Auto-graded quiz', gradedBy: req.user._id, action: 'graded' });
  await sub.save();

  // Notify teachers so their live dashboard/gradebook refreshes with the auto-graded quiz.
  await dispatchClassEvent(req.class, {
    type: 'submission.created',
    actorId: String(req.user._id),
    audience: ['teacher'],
    studentName: req.user.name,
    title: cw.title,
    late: sub.late,
    link: `/classes/${cw.class}/classwork/${cw._id}/submissions`,
  });

  res.status(201).json({ submission: sub, result, expired });
});

// ---------- TEACHER ----------

// GET /api/classwork/:classworkId/submissions  (roster + submission status incl. missing)
router.get('/classwork/:classworkId/submissions', loadClasswork, async (req, res) => {
  const klass = req.class;
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const cw = req.classwork;

  let studentIds = (await Enrollment.find({ class: cw.class, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  if (cw.assignedTo && cw.assignedTo.length) {
    const set = new Set(cw.assignedTo.map(String));
    studentIds = studentIds.filter(id => set.has(id));
  }

  const students = await User.find({ _id: { $in: studentIds } }).select('name email avatarColor').lean();
  const subs = await Submission.find({ classwork: cw._id }).lean();
  const subByStudent = new Map(subs.map(s => [s.student.toString(), s]));
  const exts = await ExtensionRequest.find({ classwork: cw._id, status: 'approved' }).select('student extendedDueAt').lean();
  const extByStudent = new Map(exts.filter(e => e.extendedDueAt).map(e => [String(e.student), e.extendedDueAt]));
  const now = new Date();

  const roster = students.map(st => {
    const s = subByStudent.get(st._id.toString());
    return {
      student: st,
      submission: s || null,
      status: rosterStatus(cw, st._id, s, extByStudent, now),
      points: s && s.grade ? s.grade.points : undefined,
      late: s ? s.late : false,
    };
  });

  res.json({ items: roster, classwork: { title: cw.title, pointsPossible: cw.pointsPossible, dueAt: cw.dueAt } });
});

// GET /api/submissions/:id
router.get('/submissions/:id', async (req, res) => {
  const sub = await Submission.findById(req.params.id).populate('student', 'name email avatarColor').lean();
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const klass = await Class.findById(sub.class);
  const teacher = await isTeacherOf(klass, req.user);
  const isOwn = sub.student && (sub.student._id.toString() === req.user._id.toString());
  if (!teacher && !isOwn) return res.status(403).json({ error: 'Not allowed.' });
  res.json({ submission: sub });
});

// PATCH /api/submissions/:id/grade  { points, draftPoints, feedback, privateNote }
router.patch('/submissions/:id/grade', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const klass = await Class.findById(sub.class);
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const cw = await Classwork.findById(sub.classwork);

  const { points, draftPoints, feedback, privateNote } = req.body || {};
  if (points !== undefined) sub.grade.points = Number(points);
  if (draftPoints !== undefined) sub.grade.draftPoints = Number(draftPoints);
  if (feedback !== undefined) sub.grade.feedback = String(feedback).slice(0, 10000);
  if (privateNote !== undefined) sub.grade.privateNote = String(privateNote).slice(0, 10000);
  sub.grade.pointsPossible = cw.pointsPossible;
  sub.grade.gradedBy = req.user._id;
  sub.grade.gradedAt = new Date();
  if (sub.status === 'assigned') sub.status = 'submitted';
  sub.grade.history.push({ points: sub.grade.points, feedback: sub.grade.feedback, gradedBy: req.user._id, action: 'graded' });
  await sub.save();
  res.json({ submission: sub });
});

// POST /api/submissions/:id/return  { points?, feedback? } -> assign grade + return to student + notify
router.post('/submissions/:id/return', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const klass = await Class.findById(sub.class);
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const cw = await Classwork.findById(sub.classwork);

  const { points, feedback } = req.body || {};
  // DOMAIN: grade through the encapsulated Submission.applyGrade() (teacher-only).
  const domainSub = new GradedSubmission({ studentId: sub.student, classworkId: sub.classwork, pointsPossible: cw.pointsPossible, status: sub.status });
  let domainGrade;
  try {
    domainGrade = domainSub.applyGrade(AccountFactory.fromUser(req.user), {
      points: points !== undefined ? points : (sub.grade.draftPoints !== undefined && sub.grade.points === undefined ? sub.grade.draftPoints : undefined),
      feedback,
    }).toGrade();
  } catch (err) { return res.status(400).json({ error: err.message }); }
  if (domainGrade.points !== undefined) sub.grade.points = domainGrade.points;
  if (feedback !== undefined) sub.grade.feedback = domainGrade.feedback;
  // STRATEGY pattern: apply the assignment's late-penalty policy (0% = no change).
  const effectiveDue = await dueAtFor(cw, sub.student);
  if (sub.grade.points !== undefined && sub.late && cw.latePenaltyPercent > 0 && sub.submittedAt && effectiveDue) {
    const unit = ['hour', 'day', 'week'].includes(cw.latePenaltyUnit) ? cw.latePenaltyUnit : 'day';
    const unitMs = unit === 'hour' ? 3600e3 : unit === 'week' ? 7 * 864e5 : 864e5;
    const unitsLate = Math.max(1, Math.ceil((new Date(sub.submittedAt) - new Date(effectiveDue)) / unitMs));
    const policy = penaltyFor(cw.latePenaltyPercent);
    const adjusted = policy.apply(sub.grade.points, unitsLate);
    if (adjusted !== sub.grade.points) {
      sub.grade.history.push({ points: sub.grade.points, feedback: `Late penalty -${policy.penaltyPercent(unitsLate)}% (${unitsLate} ${unit}${unitsLate === 1 ? '' : 's'})`, gradedBy: req.user._id, action: 'late-penalty' });
      sub.grade.points = adjusted;
    }
  }
  sub.grade.pointsPossible = cw.pointsPossible;
  sub.grade.gradedBy = req.user._id;
  sub.grade.gradedAt = new Date();
  sub.grade.returnedAt = new Date();
  sub.status = 'returned';
  sub.grade.history.push({ points: sub.grade.points, feedback: sub.grade.feedback, gradedBy: req.user._id, action: 'returned' });
  await sub.save();

  await dispatchClassEvent(klass, {
    type: 'grade.returned',
    actorId: String(req.user._id),
    audience: ['student'],
    audienceIds: [String(sub.student)],
    title: cw.title,
    points: sub.grade.points,
    pointsPossible: cw.pointsPossible,
    link: `/classes/${sub.class}/classwork/${sub.classwork}`,
  });
  // Emit real-time event so the student's gradebook/notification badge updates instantly
  emit(sub.student._id.toString(), { type: 'gradeReturned', submissionId: sub._id.toString(), points: sub.grade.points, pointsPossible: cw.pointsPossible, feedback: sub.grade.feedback });
  res.json({ submission: sub });
});

// POST /api/submissions/:id/reclaim  -> teacher takes back; student can edit again
router.post('/submissions/:id/reclaim', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const klass = await Class.findById(sub.class);
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const cw = await Classwork.findById(sub.classwork);
  sub.status = 'submitted';
  sub.grade.history.push({ gradedBy: req.user._id, action: 'reclaimed', at: new Date() });
  await sub.save();
  await notify(sub.student, { type: 'grade', title: `Reclaimed: ${cw.title}`, body: 'Your teacher reopened this submission.', link: `/classes/${sub.class}/classwork/${sub.classwork}`, classId: sub.class });
  // Emit real-time event so the student can resume work instantly
  emit(sub.student._id.toString(), { type: 'gradeReclaimed', submissionId: sub._id.toString(), points: sub.grade.points });
  res.json({ submission: sub });
});

// POST /api/submissions/:id/excused { excused: true }
router.post('/submissions/:id/excused', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const klass = await Class.findById(sub.class);
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const excused = req.body.excused !== false;
  sub.status = excused ? 'excused' : 'assigned';
  sub.excusedBy = excused ? req.user._id : undefined;
  await sub.save();
  res.json({ submission: sub });
});

// POST /api/classwork/:classworkId/excused { studentId, excused }
router.post('/classwork/:classworkId/excused', loadClasswork, async (req, res) => {
  if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const { studentId, excused = true } = req.body || {};
  if (!studentId) return res.status(400).json({ error: 'studentId is required.' });
  const sub = await upsertSubmission(req.classwork, studentId);
  sub.status = excused ? 'excused' : 'assigned';
  sub.excusedBy = excused ? req.user._id : undefined;
  await sub.save();
  res.json({ submission: sub });
});

// POST /api/submissions/:id/missing
router.post('/submissions/:id/missing', async (req, res) => {
  const sub = await Submission.findById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  const klass = await Class.findById(sub.class);
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  sub.status = 'missing';
  await sub.save();
  res.json({ submission: sub });
});

// POST /api/classwork/:classworkId/grade-all  { points, feedback }  (Google Classroom "Grade all", but per-call; we still allow per-student)
router.post('/classwork/:classworkId/grade-all', loadClasswork, async (req, res) => {
  if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const cw = req.classwork;
  const { points, feedback = '', return: doReturn = false } = req.body || {};
  if (points === undefined) return res.status(400).json({ error: 'points is required.' });

  let studentIds = (await Enrollment.find({ class: cw.class, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  if (cw.assignedTo && cw.assignedTo.length) { const s = new Set(cw.assignedTo.map(String)); studentIds = studentIds.filter(id => s.has(id)); }

  let count = 0;
  for (const studentId of studentIds) {
    const sub = await upsertSubmission(cw, studentId);
    if (sub.status === 'excused') continue;
    sub.grade.points = Number(points);
    sub.grade.feedback = String(feedback);
    sub.grade.pointsPossible = cw.pointsPossible;
    sub.grade.gradedBy = req.user._id;
    sub.grade.gradedAt = new Date();
    sub.grade.history.push({ points: sub.grade.points, feedback: sub.grade.feedback, gradedBy: req.user._id, action: doReturn ? 'returned' : 'graded' });
    if (doReturn) { sub.status = 'returned'; sub.grade.returnedAt = new Date(); }
    await sub.save();
    count += 1;
  }
  res.json({ ok: true, graded: count });
});

// CSV export of submissions for an assignment.
router.get('/classwork/:classworkId/submissions.csv', loadClasswork, async (req, res) => {
  if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const cw = req.classwork;
  let studentIds = (await Enrollment.find({ class: cw.class, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const students = await User.find({ _id: { $in: studentIds } }).select('name email').lean();
  const subs = await Submission.find({ classwork: cw._id }).lean();
  const subByStudent = new Map(subs.map(s => [s.student.toString(), s]));
  const exts = await ExtensionRequest.find({ classwork: cw._id, status: 'approved' }).select('student extendedDueAt').lean();
  const extByStudent = new Map(exts.filter(e => e.extendedDueAt).map(e => [String(e.student), e.extendedDueAt]));
  const now = new Date();

  const headers = ['Student', 'Email', 'Status', 'Late', 'Points', 'PointsPossible', 'Feedback', 'SubmittedAt'];
  const rows = students.map(st => {
    const s = subByStudent.get(st._id.toString());
    return [
      st.name, st.email, rosterStatus(cw, st._id, s, extByStudent, now), s && s.late ? 'yes' : 'no',
      s && s.grade && s.grade.points !== undefined ? s.grade.points : '',
      cw.pointsPossible, s && s.grade ? s.grade.feedback : '', s && s.submittedAt ? new Date(s.submittedAt).toISOString() : '',
    ];
  });

  const csv = toCsv(headers, rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${(cw.title || 'assignment').replace(/[^a-z0-9]+/gi, '_')}-submissions.csv"`);
  res.send(csv);
});

// Printable submission report for an assignment (PDF).
router.get('/classwork/:classworkId/submissions.pdf', loadClasswork, async (req, res) => {
  if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const cw = req.classwork;
  const studentIds = (await Enrollment.find({ class: cw.class, role: 'student', status: 'active' }).select('user').lean()).map(e => e.user.toString());
  const students = await User.find({ _id: { $in: studentIds } }).select('name').sort({ name: 1 }).lean();
  const subs = await Submission.find({ classwork: cw._id }).lean();
  const subByStudent = new Map(subs.map(s => [s.student.toString(), s]));
  const exts = await ExtensionRequest.find({ classwork: cw._id, status: 'approved' }).select('student extendedDueAt').lean();
  const extByStudent = new Map(exts.filter(e => e.extendedDueAt).map(e => [String(e.student), e.extendedDueAt]));
  const now = new Date();
  const rows = students.map(st => {
    const s = subByStudent.get(st._id.toString());
    const pts = s && s.grade && s.grade.points !== undefined ? s.grade.points + '/' + cw.pointsPossible : '-';
    return [
      st.name,
      rosterStatus(cw, st._id, s, extByStudent, now),
      pts,
      s && s.late ? 'late' : '',
      s && s.submittedAt ? new Date(s.submittedAt).toLocaleDateString() : '',
      s && s.grade ? String(s.grade.feedback || '').slice(0, 60) : '',
    ];
  });
  const grades = subs.map(s => s.grade && s.grade.points).filter(p => typeof p === 'number');
  const avg = grades.length ? Math.round((grades.reduce((a, b) => a + b, 0) / grades.length) * 10) / 10 : 0;
  streamTablePdf(res, {
    title: cw.title + ' - Submissions',
    subtitle: `${students.length} students · ${cw.pointsPossible} points · ${grades.length} graded${grades.length ? ' · average ' + avg : ''}`,
    columns: [{ label: 'Student', width: 150 }, { label: 'Status', width: 80 }, { label: 'Points', width: 60 }, { label: 'Late', width: 40 }, { label: 'Submitted', width: 70 }, { label: 'Feedback', width: 300 }],
    rows,
    filename: (cw.title || 'assignment').replace(/[^a-z0-9]+/gi, '_') + '-submissions.pdf',
  });
});

module.exports = router;
