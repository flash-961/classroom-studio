'use strict';

const express = require('express');
const { Classwork, Enrollment, Submission } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { loadClass, requireClassTeacher, requireClassMember, isTeacherOf } = require('../middleware/classAccess');
const { array } = require('../middleware/upload');
const { storeUpload } = require('../utils/files');
const { notifyMany } = require('../utils/notify');
const { emitMany } = require('../utils/events');
const PostFactory = require('../domain/classwork/PostFactory');
const { buildClassTree } = require('../domain/composite/ClassComposite');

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

async function studentsOf(classId) {
  const enr = await Enrollment.find({ class: classId, role: 'student', status: 'active' }).select('user').lean();
  return enr.map(e => e.user.toString());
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

  // COMPOSITE pattern: Class -> Topics -> Posts with shared operations.
  const subs = await Submission.find({ class: req.class._id, student: req.user._id }).select('classwork student status grade').lean();
  const tree = buildClassTree(items, subs);
  res.json({ items, topicSummary: tree.report(req.user._id) });
}

async function createClasswork(req, res) {
  const body = req.body || {};
  const { type = 'assignment', title, description = '', topic = '', dueAt, pointsPossible, allowLate, assignedTo, state = 'published', scheduledAt, gradingCategory, rubric, quiz, latePenaltyPercent } = body;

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
    allowLate: allowLate !== undefined ? !!allowLate : true,
    assignedTo: Array.isArray(assignedTo) ? assignedTo : [],
    state: post.state,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
    gradingCategory: gradingCategory || 'Uncategorized',
    rubric: rubric && rubric.criteria ? { criteria: rubric.criteria } : { criteria: [] },
    quiz: type === 'quiz' ? normalizeQuiz(quiz) : undefined,
    createdBy: req.user._id,
  });

  if (cw.state === 'published') await publishNotify(cw, req.user);
  res.status(201).json({ classwork: cw });
}

function normalizeQuiz(quiz) {
  const q = quiz || {};
  return {
    shuffleQuestions: !!q.shuffleQuestions,
    shuffleOptions: !!q.shuffleOptions,
    timeLimitMinutes: Number(q.timeLimitMinutes || 0),
    questions: Array.isArray(q.questions) ? q.questions : [],
  };
}

async function publishNotify(cw, actor) {
  let recipients;
  if (cw.assignedTo && cw.assignedTo.length) recipients = cw.assignedTo.map(String);
  else recipients = await studentsOf(cw.class);
  recipients = recipients.filter(id => id !== actor._id.toString());
  const verb = cw.type === 'material' ? 'posted material' : cw.type === 'quiz' ? 'posted a quiz' : 'posted an assignment';
  await notifyMany(recipients, {
    type: 'classwork',
    title: `${actor.name} ${verb}: ${cw.title}`,
    body: cw.dueAt ? `Due ${new Date(cw.dueAt).toLocaleString()}` : '',
    link: `/classes/${cw.class}/classwork/${cw._id}`,
    classId: cw.class,
  });
  // Emit real-time event so open class streams refresh instantly
  emitMany(recipients.map(String), { type: 'newClasswork', classId: cw.class.toString(), classworkId: cw._id.toString(), title: cw.title });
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
  // Strip answer keys for students on quizzes.
  const cw = req.classwork.toObject();
  if (!teacher && cw.type === 'quiz' && cw.quiz) {
    cw.quiz.questions = (cw.quiz.questions || []).map(q => ({ _id: q._id, prompt: q.prompt, type: q.type, points: q.points, options: (q.options || []).map(o => ({ _id: o._id, text: o.text })), shuffleOptions: q.shuffleOptions }));
  }
  res.json({ classwork: cw, myRole: teacher ? 'teacher' : 'student' });
});

router.patch('/:id', loadClasswork, requireClassTeacher, async (req, res) => {
  const allowed = ['title', 'description', 'topic', 'dueAt', 'pointsPossible', 'allowLate', 'latePenaltyPercent', 'closeSubmissionsAt', 'assignedTo', 'gradingCategory', 'rubric', 'quiz', 'state', 'scheduledAt', 'type'];
  const cw = req.classwork;
  const wasPublished = cw.state === 'published';
  for (const key of allowed) {
    if (req.body[key] === undefined) continue;
    if (key === 'dueAt' || key === 'closeSubmissionsAt' || key === 'scheduledAt') cw[key] = req.body[key] ? new Date(req.body[key]) : undefined;
    else if (key === 'quiz') cw.quiz = normalizeQuiz(req.body.quiz);
    else cw[key] = req.body[key];
  }
  await cw.save();
  if (!wasPublished && cw.state === 'published') await publishNotify(cw, req.user);
  res.json({ classwork: cw });
});

router.delete('/:id', loadClasswork, requireClassTeacher, async (req, res) => { req.classwork.trashed = true; req.classwork.trashedAt = new Date(); await req.classwork.save(); res.json({ ok: true }); });

router.post('/:id/publish', loadClasswork, requireClassTeacher, async (req, res) => { req.classwork.state = 'published'; req.classwork.scheduledAt = undefined; await req.classwork.save(); await publishNotify(req.classwork, req.user); res.json({ classwork: req.classwork }); });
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
