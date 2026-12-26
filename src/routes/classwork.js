'use strict';

const express = require('express');
const { Classwork, Submission, ExtensionRequest } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { loadClass, requireClassTeacher, requireClassMember, isTeacherOf } = require('../middleware/classAccess');
const { array } = require('../middleware/upload');
const { storeUpload } = require('../utils/files');
const { emitMany } = require('../utils/events');
const { dispatchClassEvent } = require('../utils/classroomEvents');
const { buildQuizSnapshot, sanitizeQuestions, allowedType } = require('../utils/quiz');
const PostFactory = require('../domain/classwork/PostFactory');
const ClassRoom = require('../domain/classroom/ClassRoom');

const router = express.Router();
router.use(requireAuth);

// ---------- helpers ----------
async function loadClasswork(req, res, next) {
  try {
    const cw = await Classwork.findById(req.params.id);
    if (!cw || cw.trashed) return res.status(404).json({ error: 'Classwork not found.' });
    req.classwork = cw;
    req.class = await require('../models').Class.findById(cw.class);
    if (!req.class || req.class.trashed) return res.status(404).json({ error: 'Class not found.' });
    return next();
  } catch (err) { return next(err); }
}

function isVisibleToStudent(cw, userId) {
  if (cw.state !== 'published') return false;
  if (cw.scheduledAt && cw.scheduledAt > new Date()) return false;
  if (cw.assignedTo && cw.assignedTo.length > 0) {
    return cw.assignedTo.some(id => id.toString() === userId.toString());
  }
  return true;
}

// ---------- class-scoped: list + create ----------
async function listClasswork(req, res) {
  const teacher = await isTeacherOf(req.class, req.user);
  const filter = { class: req.class._id, trashed: false };
  if (!teacher) filter.state = 'published';
  if (req.query.type) filter.type = req.query.type;
  if (req.query.topic) filter.topic = req.query.topic;
  let items = await Classwork.find(filter).sort({ dueAt: 1, createdAt: -1 }).lean();
  if (!teacher) items = items.filter(cw => isVisibleToStudent(cw, req.user._id));
  if (teacher && req.query.includeScheduled === 'false') items = items.filter(cw => !(cw.scheduledAt && cw.scheduledAt > new Date()));

  // COMPOSITE pattern: Class -> Topics -> Posts with shared operations,
  // wrapped in a ClassRoom (composite + observer subject).
  const subs = await Submission.find({ class: req.class._id, student: req.user._id }).select('classwork student status grade').lean();
  const room = ClassRoom.fromDocs(req.class, items, subs);
  res.json({ items, topicSummary: room.report(req.user._id) });
}

async function createClasswork(req, res) {
  const body = req.body || {};
  const { type = 'assignment', title, description = '', topic = '', dueAt, pointsPossible, allowLate, assignedTo, state = 'published', scheduledAt, gradingCategory, quiz, latePenaltyPercent, latePenaltyUnit } = body;

  // FACTORY pattern: build the right ClassPost subclass and let it validate.
  let post;
  try {
    post = PostFactory.create(type, {
      title,
      description,
      pointsPossible: pointsPossible !== undefined ? Number(pointsPossible) : (type === 'assignment' ? 100 : 0),
      dueAt,
      state,
      quiz,
    });
  } catch (err) { return res.status(400).json({ error: err.message }); }

  const cw = await Classwork.create({
    class: req.class._id,
    type: post.type,
    title: post.title,
    description: post.description,
    topic: String(topic || '').trim(),
    dueAt: post.dueAt || undefined,
    pointsPossible: post.pointsPossible,
    latePenaltyPercent: Math.max(0, Math.min(100, Number(latePenaltyPercent) || 0)),
    latePenaltyUnit: ['hour', 'day', 'week'].includes(latePenaltyUnit) ? latePenaltyUnit : 'day',
    allowLate: allowLate !== undefined ? !!allowLate : true,
    assignedTo: Array.isArray(assignedTo) ? assignedTo : [],
    state: post.state,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
    gradingCategory: gradingCategory || 'Uncategorized',
    quiz: type === 'quiz' ? normalizeQuiz(quiz) : undefined,
    createdBy: req.user._id,
  });

  if (cw.state === 'published') await publishNotify(cw, req.user, req.class);
  res.status(201).json({ classwork: cw });
}

function normalizeQuiz(quiz) {
  const q = quiz || {};
  const questions = (Array.isArray(q.questions) ? q.questions : [])
    .filter(qq => qq && String(qq.prompt || '').trim())
    .map(qq => ({
      prompt: String(qq.prompt).slice(0, 4000),
      type: allowedType(qq.type),
      points: Math.max(0, Number(qq.points) || 0),
      explanation: String(qq.explanation || '').slice(0, 1000),
      options: (Array.isArray(qq.options) ? qq.options : [])
        .filter(o => o && String(o.text || '').trim())
        .map(o => ({ text: String(o.text).slice(0, 1000), correct: !!o.correct })),
    }))
    .filter(qq => qq.options.length >= 2 && qq.options.some(o => o.correct));
  return {
    shuffleQuestions: q.shuffleQuestions !== false,
    shuffleOptions: q.shuffleOptions !== false,
    timeLimitMinutes: Math.max(0, Number(q.timeLimitMinutes || 0)),
    questionCount: Math.max(0, Number(q.questionCount || 0)),
    questions,
  };
}

async function publishNotify(cw, actor, klass) {
  const assigned = cw.assignedTo && cw.assignedTo.length ? cw.assignedTo.map(String) : undefined;
  // OBSERVER pattern: ClassRoomSubject notifies StudentObservers, whose
  // payloads are delivered as notifications.
  const delivered = await dispatchClassEvent(klass, {
    type: 'classwork.published',
    actorId: String(actor._id),
    actorName: actor.name,
    audience: ['student'],
    audienceIds: assigned,
    classworkType: cw.type,
    title: cw.title,
    dueAt: cw.dueAt,
    link: `/classes/${cw.class}/classwork/${cw._id}`,
  });
  // Emit real-time event so open class streams refresh instantly
  emitMany(delivered.map(d => d.user), { type: 'newClasswork', classId: cw.class.toString(), classworkId: cw._id.toString(), title: cw.title });
}

// ---------- class-scoped router ----------
const classScoped = express.Router({ mergeParams: true });
classScoped.use(requireAuth, loadClass);
classScoped.get('/', requireClassMember, listClasswork);
classScoped.post('/', requireClassTeacher, createClasswork);
router.classScoped = classScoped;

// ---------- item router ----------
router.get('/:id', loadClasswork, requireClassMember, async (req, res) => {
  const teacher = await isTeacherOf(req.class, req.user);
  if (!teacher && !isVisibleToStudent(req.classwork, req.user._id)) return res.status(404).json({ error: 'Classwork not found.' });
  const cw = req.classwork.toObject();
  const mySub = cw.type === 'quiz' ? await Submission.findOne({ classwork: cw._id, student: req.user._id }).lean() : null;
  const gradedAttempt = mySub && (mySub.status === 'returned' || (mySub.grade && mySub.grade.points !== undefined));
  let quizLocked = false;
  let remainingMs = null;
  let quizQuestions = null;

  if (!teacher && cw.type === 'quiz' && cw.quiz) {
    if (gradedAttempt) {
      quizQuestions = (cw.quiz.questions || []).map(q => ({
        ...q,
        options: (q.options || []).map(o => ({ _id: o._id, text: o.text, correct: !!o.correct })),
      }));
    } else if (mySub && mySub.quizStartedAt && mySub.quizSnapshot) {
      quizQuestions = sanitizeQuestions(mySub.quizSnapshot);
      if (cw.quiz.timeLimitMinutes > 0) {
        remainingMs = Math.max(0, cw.quiz.timeLimitMinutes * 60000 - (Date.now() - new Date(mySub.quizStartedAt).getTime()));
      }
    } else {
      quizLocked = true;
    }
    cw.quiz = {
      timeLimitMinutes: cw.quiz.timeLimitMinutes || 0,
      questionCount: cw.quiz.questionCount || 0,
      shuffleQuestions: cw.quiz.shuffleQuestions !== false,
      shuffleOptions: cw.quiz.shuffleOptions !== false,
      questions: quizQuestions || [],
    };
  }
  res.json({
    classwork: cw,
    myRole: teacher ? 'teacher' : 'student',
    quizRemainingMs: remainingMs,
    quizLocked,
    mySubmission: mySub || null,
  });
});

// Student explicitly starts a quiz: creates/locks the per-student randomized
// question set and starts the server-side timer (once; reload cannot reset it).
router.post('/:id/quiz-start', loadClasswork, requireClassMember, async (req, res) => {
  const cw = req.classwork;
  const teacher = await isTeacherOf(req.class, req.user);
  if (teacher) return res.status(403).json({ error: 'Teachers do not take quizzes.' });
  if (cw.type !== 'quiz' || !cw.quiz) return res.status(400).json({ error: 'This classwork is not a quiz.' });
  if (!isVisibleToStudent(cw, req.user._id)) return res.status(404).json({ error: 'Quiz not found.' });
  const sourceQuestions = (cw.quiz.questions || []).filter(q => q && String(q.prompt || '').trim());
  if (sourceQuestions.length === 0) return res.status(400).json({ error: 'This quiz has no questions yet.' });

  let sub = await Submission.findOne({ classwork: cw._id, student: req.user._id });
  if (sub && (sub.status === 'submitted' || sub.status === 'returned' || (sub.grade && sub.grade.points !== undefined))) {
    return res.status(400).json({ error: 'You have already submitted this quiz.' });
  }
  if (sub && sub.quizStartedAt && sub.quizSnapshot) {
    const remainingMs = cw.quiz.timeLimitMinutes > 0
      ? Math.max(0, cw.quiz.timeLimitMinutes * 60000 - (Date.now() - new Date(sub.quizStartedAt).getTime()))
      : null;
    return res.json({
      submission: sub,
      quiz: { timeLimitMinutes: cw.quiz.timeLimitMinutes || 0, questions: sanitizeQuestions(sub.quizSnapshot) },
      quizRemainingMs: remainingMs,
    });
  }
  if (cw.closeSubmissionsAt && new Date() > cw.closeSubmissionsAt) {
    return res.status(400).json({ error: 'Submissions are closed for this quiz.' });
  }
  const effectiveDue = await ExtensionRequest.effectiveDueAt(cw._id, req.user._id, cw.dueAt);
  if (effectiveDue && new Date() > new Date(effectiveDue)) {
    return res.status(400).json({ error: 'The due date has passed. This quiz can no longer be started.' });
  }
  const snapshot = buildQuizSnapshot(cw.toObject(), req.user._id);
  if (!sub) {
    try {
      sub = await Submission.create({
        classwork: cw._id, class: cw.class, student: req.user._id,
        status: 'assigned', quizStartedAt: new Date(), quizSnapshot: snapshot,
      });
    } catch {
      sub = await Submission.findOne({ classwork: cw._id, student: req.user._id });
    }
  } else {
    sub.quizStartedAt = new Date();
    sub.quizSnapshot = snapshot;
    sub.status = 'assigned';
    await sub.save();
  }
  const remainingMs = cw.quiz.timeLimitMinutes > 0 ? cw.quiz.timeLimitMinutes * 60000 : null;
  res.status(201).json({
    submission: sub,
    quiz: { timeLimitMinutes: cw.quiz.timeLimitMinutes || 0, questions: sanitizeQuestions(snapshot) },
    quizRemainingMs: remainingMs,
  });
});

router.patch('/:id', loadClasswork, requireClassTeacher, async (req, res) => {
  const allowed = ['title', 'description', 'topic', 'dueAt', 'pointsPossible', 'allowLate', 'latePenaltyPercent', 'latePenaltyUnit', 'closeSubmissionsAt', 'assignedTo', 'gradingCategory', 'quiz', 'state', 'scheduledAt', 'type'];
  const cw = req.classwork;
  const wasPublished = cw.state === 'published';
  for (const key of allowed) {
    if (req.body[key] === undefined) continue;
    if (key === 'dueAt' || key === 'closeSubmissionsAt' || key === 'scheduledAt') cw[key] = req.body[key] ? new Date(req.body[key]) : undefined;
    else if (key === 'quiz') cw.quiz = normalizeQuiz(req.body.quiz);
    else cw[key] = req.body[key];
  }
  await cw.save();
  if (!wasPublished && cw.state === 'published') await publishNotify(cw, req.user, req.class);
  res.json({ classwork: cw });
});

router.delete('/:id', loadClasswork, requireClassTeacher, async (req, res) => { req.classwork.trashed = true; req.classwork.trashedAt = new Date(); await req.classwork.save(); res.json({ ok: true }); });

router.post('/:id/publish', loadClasswork, requireClassTeacher, async (req, res) => { req.classwork.state = 'published'; req.classwork.scheduledAt = undefined; await req.classwork.save(); await publishNotify(req.classwork, req.user, req.class); res.json({ classwork: req.classwork }); });
router.post('/:id/unpublish', loadClasswork, requireClassTeacher, async (req, res) => { req.classwork.state = 'draft'; await req.classwork.save(); res.json({ classwork: req.classwork }); });
router.post('/:id/schedule', loadClasswork, requireClassTeacher, async (req, res) => {
  const { scheduledAt } = req.body || {};
  if (!scheduledAt) return res.status(400).json({ error: 'scheduledAt is required.' });
  req.classwork.state = 'scheduled'; req.classwork.scheduledAt = new Date(scheduledAt); await req.classwork.save();
  res.json({ classwork: req.classwork });
});

// A restore endpoint that can find trashed classwork (loadClasswork filters trashed out).
router.post('/:id/restore', async (req, res, next) => {
  try {
    const cw = await Classwork.findById(req.params.id);
    if (!cw) return res.status(404).json({ error: 'Classwork not found.' });
    const klass = await require('../models').Class.findById(cw.class);
    if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
    cw.trashed = false; cw.trashedAt = undefined; await cw.save();
    return res.json({ classwork: cw });
  } catch (err) { return next(err); }
});

// ---- Materials on classwork ----
router.get('/:id/materials', loadClasswork, requireClassMember, async (req, res) => { res.json({ items: req.classwork.materials }); });

// Upload one or more files as class materials (teacher). Multipart field: files (or file).
router.post('/:id/materials', loadClasswork, requireClassTeacher, array('files', 20), async (req, res) => {
  const files = req.files || [];
  const added = [];
  for (const f of files) {
    const upload = await storeUpload({ buffer: f.buffer, filename: f.originalname, mimeType: f.mimetype, uploader: req.user._id, classId: req.class._id, context: 'material' });
    const ref = { upload: upload._id, name: upload.filename, mimeType: upload.mimeType, size: upload.size, kind: 'file', url: '' };
    req.classwork.materials.push(ref);
    added.push(ref);
  }
  await req.classwork.save();
  res.status(201).json({ added, materials: req.classwork.materials });
});

// Add a link material.
router.post('/:id/materials/link', loadClasswork, requireClassTeacher, async (req, res) => {
  const { name, url } = req.body || {};
  if (!url) return res.status(400).json({ error: 'url is required.' });
  const ref = { kind: 'link', name: name || url, url: String(url), mimeType: 'text/uri-list', size: 0 };
  req.classwork.materials.push(ref);
  await req.classwork.save();
  res.status(201).json({ added: ref, materials: req.classwork.materials });
});

router.delete('/:id/materials/:materialId', loadClasswork, requireClassTeacher, async (req, res) => {
  const before = req.classwork.materials.length;
  req.classwork.materials = req.classwork.materials.filter(m => m._id.toString() !== req.params.materialId);
  await req.classwork.save();
  res.json({ ok: req.classwork.materials.length < before, materials: req.classwork.materials });
});

module.exports = router;
