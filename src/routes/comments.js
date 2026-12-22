'use strict';

const express = require('express');
const { Comment, Class, Classwork, Enrollment } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { isTeacherOf, isMember } = require('../middleware/classAccess');
const { notify, notifyMany } = require('../utils/notify');
const { array } = require('../middleware/upload');
const { storeUpload } = require('../utils/files');

const router = express.Router();
router.use(requireAuth);

async function loadClass(classId) { return Class.findById(classId); }

// ---- Class-wide comments (stream or assignment) ----
router.get('/classes/:classId/comments', async (req, res) => {
  const klass = await loadClass(req.params.classId);
  if (!klass || !(await isMember(klass, req.user))) return res.status(403).json({ error: 'Not allowed.' });
  const filter = { class: klass._id, scope: 'class', deleted: false };
  if (req.query.classwork) filter.classwork = req.query.classwork;
  else if (req.query.stream === 'true') filter.classwork = { $exists: false };
  const items = await Comment.find(filter).sort({ createdAt: 1 }).populate('author', 'name avatarColor').lean();
  res.json({ items });
});

router.post('/classes/:classId/comments', array('files', 5), async (req, res) => {
  const klass = await loadClass(req.params.classId);
  if (!klass || !(await isMember(klass, req.user))) return res.status(403).json({ error: 'Not allowed.' });
  const teacher = await isTeacherOf(klass, req.user);
  if (!teacher && !klass.studentCommentsEnabled) return res.status(403).json({ error: 'Student comments are disabled.' });
  const { body = '', classwork, parent, attachments = '[]' } = req.body || {};

  // Attachments: links arrive as JSON, files as multipart.
  let links = attachments;
  if (typeof attachments === 'string') { try { links = JSON.parse(attachments); } catch { links = []; } }
  if (!Array.isArray(links)) links = [];
  links = links.filter(a => a && a.url).slice(0, 10).map(a => ({ name: String(a.name || a.url).slice(0, 200), url: String(a.url).slice(0, 2000) }));
  const stored = [];
  for (const f of (req.files || [])) {
    // eslint-disable-next-line no-await-in-loop
    const upload = await storeUpload({ buffer: f.buffer, filename: f.originalname, mimeType: f.mimetype, uploader: req.user._id, classId: klass._id, context: 'other' });
    stored.push({ name: upload.filename, upload: upload._id, url: '' });
  }
  const allAttachments = [...links, ...stored];
  if (!String(body).trim() && allAttachments.length === 0) return res.status(400).json({ error: 'Comment body required.' });
  const c = await Comment.create({ class: klass._id, classwork: classwork || undefined, scope: 'class', author: req.user._id, body: String(body).slice(0, 10000), parent: parent || undefined, attachments: allAttachments });
  // notify others
  const enr = await Enrollment.find({ class: klass._id, status: 'active' }).select('user').lean();
  const ids = enr.map(e => e.user.toString()).concat([klass.owner.toString()]).filter(id => id !== req.user._id.toString());
  await notifyMany(ids, { type: 'comment', title: `${req.user.name} commented${classwork ? ' on an assignment' : ''}`, body: String(body).slice(0, 140), link: `/classes/${klass._id}${classwork ? `/classwork/${classwork}` : ''}`, classId: klass._id });
  res.status(201).json({ comment: await Comment.findById(c._id).populate('author', 'name avatarColor').lean() });
});

// ---- Private 1:1 comments on an assignment (student <-> teacher) ----
router.get('/classwork/:classworkId/private-comments', async (req, res) => {
  const cw = await Classwork.findById(req.params.classworkId);
  if (!cw) return res.status(404).json({ error: 'Classwork not found.' });
  const klass = await Class.findById(cw.class);
  const teacher = await isTeacherOf(klass, req.user);
  const me = req.user._id.toString();
  // which student's thread?
  let studentId;
  if (teacher) studentId = req.query.student;
  else studentId = me;
  if (!studentId) return res.json({ items: [] });
  const filter = { classwork: cw._id, scope: 'private', deleted: false, student: studentId };
  // students can only see own thread; teacher can see any in class
  if (!teacher && studentId !== me) return res.status(403).json({ error: 'Not allowed.' });
  const items = await Comment.find(filter).sort({ createdAt: 1 }).populate('author', 'name avatarColor').lean();
  res.json({ items });
});

router.post('/classwork/:classworkId/private-comments', async (req, res) => {
  const cw = await Classwork.findById(req.params.classworkId);
  if (!cw) return res.status(404).json({ error: 'Classwork not found.' });
  const klass = await Class.findById(cw.class);
  const teacher = await isTeacherOf(klass, req.user);
  const me = req.user._id.toString();
  const { body = '', student, parent } = req.body || {};
  if (!String(body).trim()) return res.status(400).json({ error: 'Comment body required.' });
  let studentId;
  if (teacher) { studentId = student; if (!studentId) return res.status(400).json({ error: 'student required.' }); }
  else studentId = me;
  const c = await Comment.create({ class: cw.class, classwork: cw._id, scope: 'private', student: studentId, author: req.user._id, body: String(body).slice(0, 10000), parent: parent || undefined });
  // notify counterpart
  if (teacher) await notify(studentId, { type: 'comment', title: `Private comment on ${cw.title}`, body: String(body).slice(0, 140), link: `/classes/${cw.class}/classwork/${cw._id}`, classId: cw.class });
  else { const ids = [klass.owner.toString(), ...(await Enrollment.find({ class: klass._id, role: 'teacher', status: 'active' }).select('user').lean()).map(e => e.user.toString())]; await notifyMany([...new Set(ids)].filter(id => id !== me), { type: 'comment', title: `Private comment on ${cw.title}`, body: String(body).slice(0, 140), link: `/classes/${cw.class}/classwork/${cw._id}`, classId: cw.class }); }
  res.status(201).json({ comment: c });
});

// edit own / delete own (GC can't edit/delete; we can)
router.patch('/comments/:id', async (req, res) => {
  const c = await Comment.findById(req.params.id);
  if (!c || c.deleted) return res.status(404).json({ error: 'Not found.' });
  if (c.author.toString() !== req.user._id.toString()) return res.status(403).json({ error: 'Can only edit your own.' });
  if (req.body.body !== undefined) c.body = String(req.body.body).slice(0, 10000);
  c.editedAt = new Date(); await c.save();
  res.json({ comment: c });
});
router.delete('/comments/:id', async (req, res) => {
  const c = await Comment.findById(req.params.id);
  if (!c || c.deleted) return res.status(404).json({ error: 'Not found.' });
  const klass = await Class.findById(c.class);
  const teacher = await isTeacherOf(klass, req.user);
  if (c.author.toString() !== req.user._id.toString() && !teacher) return res.status(403).json({ error: 'Not allowed.' });
  c.deleted = true; c.body = ''; await c.save();
  res.json({ ok: true });
});

module.exports = router;
