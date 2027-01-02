'use strict';

const express = require('express');
const { Class, Enrollment, User, Classwork, Submission } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { loadClass, requireClassTeacher, requireClassMember, isTeacherOf, isOwner } = require('../middleware/classAccess');
const { notify } = require('../utils/notify');
const { getSettings } = require('../utils/settings');

const router = express.Router();
router.use(requireAuth);

// ---- Create class (teacher or admin) ----
router.post('/', requireRole('teacher', 'admin'), async (req, res) => {
  const { title, code = '', section = '', description = '', room = '', color, folder = '', meetingInfo = '' } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'title is required.' });

  const joinCode = await Class.generateJoinCode();
  const klass = await Class.create({
    title: String(title).trim(),
    code: String(code).trim(),
    section: String(section).trim(),
    description: String(description).trim(),
    room: String(room).trim(),
    color: color || '#338F83',
    folder: String(folder).trim(),
    meetingInfo: String(meetingInfo).trim(),
    joinCode,
    owner: req.user._id,
  });

  // Owner is implicitly a teacher member.
  await Enrollment.create({ class: klass._id, user: req.user._id, role: 'teacher', status: 'active' });

  res.status(201).json({ class: klass });
});

// ---- List my classes ----
router.get('/', async (req, res) => {
  const { archived = 'false', includeTrashed = 'false', folder } = req.query;
  const wantArchived = archived === 'true';
  const me = req.user._id.toString();

  const myEnr = await Enrollment.find({ user: req.user._id, status: 'active' }).lean();
  const ownedIds = myEnr.map(e => e.class);
  const userArchivedByClass = new Map(myEnr.map(e => [e.class.toString(), !!e.archived]));

  const query = { $and: [{ trashed: includeTrashed === 'true' }, { $or: [{ _id: { $in: ownedIds } }, { owner: req.user._id }] }] };
  if (req.user.role === 'admin') query.$and = [{ trashed: includeTrashed === 'true' }];
  if (folder !== undefined) query.folder = folder;

  let classes = await Class.find(query).sort({ updatedAt: -1 }).lean();

  // Most recently opened class first (per-user), then by class activity.
  const lastUsedByClass = new Map(myEnr.map(e => [e.class.toString(), e.lastUsedAt ? new Date(e.lastUsedAt).getTime() : 0]));
  classes.sort((a, b) => {
    const la = lastUsedByClass.get(a._id.toString()) || 0;
    const lb = lastUsedByClass.get(b._id.toString()) || 0;
    if (la !== lb) return lb - la;
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  // effective archived = class-level (teacher) OR per-user (student self-archive)
  classes = classes.filter(c => {
    const clsArch = !!c.archived;
    const usrArch = userArchivedByClass.get(c._id.toString()) || false;
    return (clsArch || usrArch) === wantArchived;
  });

  const myRoleByClass = new Map(myEnr.map(e => [e.class.toString(), e.role]));
  const ids = classes.map(c => c._id);
  const counts = await Enrollment.aggregate([
    { $match: { class: { $in: ids }, status: 'active' } },
    { $group: { _id: '$class', n: { $sum: 1 }, students: { $sum: { $cond: [{ $eq: ['$role', 'student'] }, 1, 0] } } } },
  ]);
  const countByClass = new Map(counts.map(c => [c._id.toString(), c]));

  // Owner display names power the teacher line on course cards.
  const owners = await User.find({ _id: { $in: [...new Set(classes.map(c => String(c.owner)))] } }).select('name').lean();
  const ownerName = new Map(owners.map(o => [String(o._id), o.name]));
  const items = classes.map(c => {
    const cnt = countByClass.get(c._id.toString()) || { n: 0, students: 0 };
    const myRole = c.owner.toString() === me ? 'teacher' : (myRoleByClass.get(c._id.toString()) || (req.user.role === 'admin' ? 'admin' : null));
    const userArchived = userArchivedByClass.get(c._id.toString()) || false;
    return { ...c, myRole, memberCount: cnt.n, studentCount: cnt.students, userArchived, ownerName: ownerName.get(String(c.owner)) || '' };
  });

  res.json({ items });
});

// ---- Join a class with a code (student) ----
router.post('/join', async (req, res) => {
  const { joinCode } = req.body || {};
  if (!joinCode) return res.status(400).json({ error: 'joinCode is required.' });
  // Workspace admins can switch class joining off (admins always retain access).
  if (req.user.role !== 'admin') {
    const settings = await getSettings();
    if (!settings.allowClassJoining) return res.status(403).json({ error: 'Joining classes is disabled for this workspace.' });
  }
  const normalized = String(joinCode).toUpperCase().replace(/\s+/g, '');
  // allow both "BIO-7K2" and "BIO7K2" and raw course codes
  const klass = await Class.findOne({
    trashed: false,
    archived: false,
    $or: [
      { joinCode: normalized },
      { joinCode: normalized.replace(/-/g, '') },
      { code: new RegExp(`^${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '')}$`, 'i') },
    ],
  });
  if (!klass) return res.status(404).json({ error: 'Class code not found.' });

  if (await isTeacherOf(klass, req.user)) return res.json({ class: klass, alreadyMember: true });

  // classroom-parity: a user can join with a code; teachers joining become co-teachers, students join as students
  const classRole = req.user.role === 'student' ? 'student' : 'teacher';
  const existing = await Enrollment.findOne({ class: klass._id, user: req.user._id });
  if (existing && existing.status === 'active') return res.json({ class: klass, alreadyMember: true });
  if (existing) { existing.status = 'active'; existing.role = classRole; existing.joinedAt = new Date(); await existing.save(); }
  else await Enrollment.create({ class: klass._id, user: req.user._id, role: classRole, status: 'active' });

  // notify teachers (the owner is usually also enrolled - notify each person once)
  const teachers = await Enrollment.find({ class: klass._id, role: 'teacher', status: 'active' }).select('user').lean();
  const notifyIds = [...new Set([...teachers.map(t => t.user.toString()), klass.owner.toString()])].filter(id => id !== req.user._id.toString());
  await Promise.all(notifyIds.map(id => notify(id, { type: 'enrollment', title: `${req.user.name} joined ${klass.title}`, link: `/classes/${klass._id}/members`, classId: klass._id })));

  res.json({ class: klass, alreadyMember: false });
});

// ---- Per-user self-archive / unarchive (student hides a class; Google Classroom parity) ----
router.post('/:id/archive-self', loadClass, requireClassMember, async (req, res) => {
  await Enrollment.updateOne({ class: req.class._id, user: req.user._id }, { archived: true });
  res.json({ ok: true });
});
router.post('/:id/unarchive-self', loadClass, requireClassMember, async (req, res) => {
  await Enrollment.updateOne({ class: req.class._id, user: req.user._id }, { archived: false });
  res.json({ ok: true });
});

// ---- Single class ----
router.get('/:id', loadClass, requireClassMember, async (req, res) => {
  const klass = req.class;
  const teacher = await isTeacherOf(klass, req.user);
  const memberCount = await Enrollment.countDocuments({ class: klass._id, status: 'active' });
  // Remember this visit so the class list can sort by most recently used.
  Enrollment.updateOne({ class: klass._id, user: req.user._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
  res.json({ class: klass, myRole: teacher ? 'teacher' : 'student', memberCount });
});

// ---- Update class ----
router.patch('/:id', loadClass, requireClassTeacher, async (req, res) => {
  const allowed = ['title', 'code', 'section', 'description', 'room', 'color', 'folder', 'meetingInfo', 'studentCommentsEnabled', 'gradingScale', 'gradingCategories', 'gradingPeriods', 'commentBank'];
  for (const key of allowed) if (req.body[key] !== undefined) req.class[key] = req.body[key];
  await req.class.save();
  res.json({ class: req.class });
});

// ---- Archive / unarchive ----
router.post('/:id/archive', loadClass, requireClassTeacher, async (req, res) => { req.class.archived = true; await req.class.save(); res.json({ class: req.class }); });
router.post('/:id/unarchive', loadClass, requireClassTeacher, async (req, res) => { req.class.archived = false; await req.class.save(); res.json({ class: req.class }); });

// Load a class even when it is already trashed (the shared loadClass hides
// trashed classes, which would make "Delete forever" fail with 404).
async function loadClassAnyState(req, res, next) {
  try {
    const klass = await Class.findById(req.params.id);
    if (!klass) return res.status(404).json({ error: 'Class not found.' });
    req.class = klass;
    return next();
  } catch (err) { return next(err); }
}

// ---- Trash / restore (soft by default; ?permanent=true deletes for good) ----
router.delete('/:id', loadClassAnyState, requireClassTeacher, async (req, res) => {
  if (req.query.permanent === 'true') {
    // Delete the class and everything that belongs to it.
    const models = require('../models');
    const classId = req.class._id;
    const uploads = models.Upload ? await models.Upload.find({ class: classId }).select('gridFsId').lean() : [];
    if (uploads.length) {
      try {
        const { getBucket } = require('../db');
        const bucket = getBucket();
        for (const u of uploads) { try { await bucket.delete(u.gridFsId); } catch { /* already gone */ } }
        await models.Upload.deleteMany({ class: classId });
      } catch { /* storage cleanup is best effort */ }
    }
    await Promise.all([
      models.Enrollment.deleteMany({ class: classId }),
      models.Classwork.deleteMany({ class: classId }),
      models.Submission.deleteMany({ class: classId }),
      models.Comment.deleteMany({ class: classId }),
      models.Attendance.deleteMany({ class: classId }),
      models.Group.deleteMany({ class: classId }),
      models.ExtensionRequest.deleteMany({ class: classId }),
      models.Conversation.updateMany({ class: classId }, { $set: { class: null } }),
    ]);
    await req.class.deleteOne();
    return res.json({ ok: true, deleted: true });
  }
  req.class.trashed = true; req.class.trashedAt = new Date(); await req.class.save(); res.json({ ok: true });
});
router.post('/:id/restore', async (req, res) => {
  const klass = await Class.findById(req.params.id);
  if (!klass) return res.status(404).json({ error: 'Class not found.' });
  const teacher = await isTeacherOf(klass, req.user);
  if (!teacher) return res.status(403).json({ error: 'Teacher access required.' });
  klass.trashed = false; klass.trashedAt = undefined; await klass.save();
  res.json({ class: klass });
});

// ---- Members / roster ----
router.get('/:id/members', loadClass, requireClassMember, async (req, res) => {
  const isStaff = await isTeacherOf(req.class, req.user);
  const enrollments = await Enrollment.find({ class: req.class._id, status: 'active' })
    .populate('user', 'name email role avatarColor school').lean();
  const members = enrollments
    .filter(e => e.user)
    .map(e => ({ userId: e.user._id, name: e.user.name, ...(isStaff ? { email: e.user.email, globalRole: e.user.role } : {}), avatarColor: e.user.avatarColor, classRole: e.role, joinedAt: e.joinedAt, nickname: e.nickname }));
  // include owner if not in enrollments
  const ownerId = String(req.class.owner);
  if (!members.some(m => String(m.userId) === ownerId)) {
    const owner = await User.findById(req.class.owner).select('name email role avatarColor school').lean();
    if (owner) members.unshift({ userId: owner._id, name: owner.name, ...(isStaff ? { email: owner.email, globalRole: owner.role } : {}), avatarColor: owner.avatarColor, classRole: 'teacher', joinedAt: req.class.createdAt, nickname: '', isOwner: true });
  } else {
    // The owner is often also enrolled as a teacher - still label them as owner.
    members.forEach(m => { if (String(m.userId) === ownerId) m.isOwner = true; });
  }
  res.json({ items: members });
});

// Add/enroll a member (teacher). role = student|teacher
router.post('/:id/members', loadClass, requireClassTeacher, async (req, res) => {
  const { userId, email, role = 'student' } = req.body || {};
  let user = null;
  if (userId) user = await User.findById(userId);
  else if (email) user = await User.findOne({ email: String(email).toLowerCase().trim() });
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const classRole = role === 'teacher' ? 'teacher' : 'student';

  const existing = await Enrollment.findOne({ class: req.class._id, user: user._id });
  if (existing) { existing.status = 'active'; existing.role = classRole; await existing.save(); }
  else await Enrollment.create({ class: req.class._id, user: user._id, role: classRole, status: 'active' });

  await notify(user._id, { type: 'enrollment', title: `You were added to ${req.class.title}`, link: `/classes/${req.class._id}`, classId: req.class._id });
  res.status(201).json({ ok: true });
});

router.patch('/:id/members/:userId', loadClass, requireClassTeacher, async (req, res) => {
  const e = await Enrollment.findOne({ class: req.class._id, user: req.params.userId });
  if (!e) return res.status(404).json({ error: 'Member not found.' });
  if (req.body.role !== undefined) e.role = req.body.role === 'teacher' ? 'teacher' : 'student';
  if (req.body.nickname !== undefined) e.nickname = String(req.body.nickname).trim();
  await e.save();
  res.json({ ok: true });
});

// Remove member / leave. Teacher can remove anyone; a member can remove self.
router.delete('/:id/members/:userId', loadClass, async (req, res) => {
  const targetId = req.params.userId;
  const teacher = await isTeacherOf(req.class, req.user);
  if (!teacher && targetId !== req.user._id.toString()) return res.status(403).json({ error: 'Not allowed.' });
  if (targetId === req.class.owner.toString()) return res.status(400).json({ error: 'Cannot remove the class owner.' });
  await Enrollment.updateOne({ class: req.class._id, user: targetId }, { status: 'removed' });
  res.json({ ok: true });
});

module.exports = router;
