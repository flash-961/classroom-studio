'use strict';

const express = require('express');
const { User, Enrollment, Class, AuditLog } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/users  (admin directory; teachers can search students for enrollment)
router.get('/', async (req, res) => {
  const { q = '', role, limit = '50', page = '1' } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (q) {
    const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  // Students only see people from their own classes (teachers + classmates),
  // so they can only message those people.
  if (req.user.role === 'student') {
    const myClasses = (await Enrollment.find({ user: req.user._id, status: 'active' }).select('class').lean()).map(e => e.class);
    const [members, owned] = await Promise.all([
      Enrollment.find({ class: { $in: myClasses }, status: 'active' }).select('user').lean(),
      Class.find({ _id: { $in: myClasses } }).select('owner').lean(),
    ]);
    const ids = new Set([String(req.user._id), ...members.map(m => String(m.user)), ...owned.map(o => String(o.owner))]);
    filter._id = { $in: [...ids] };
  }
  // Non-admins get a lightweight directory (names/emails for inviting), never password hashes.
  const skip = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
  const [items, total] = await Promise.all([
    User.find(filter).select('name email role school active avatarColor avatarUpload').sort({ name: 1 }).skip(skip).limit(Math.min(200, parseInt(limit, 10))).lean(),
    User.countDocuments(filter),
  ]);
  res.json({ items, total });
});

// GET /api/users/:id
router.get('/:id', async (req, res) => {
  const user = await User.findById(req.params.id).select('name email role school bio avatarColor active').lean();
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json({ user });
});

// Admin: create user (incl. admins) POST /api/users
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, email, password, role = 'student', school = '' } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email, and password are required.' });
  if (!['student', 'teacher', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  const normalizedEmail = String(email).toLowerCase().trim();
  if (await User.findOne({ email: normalizedEmail })) return res.status(409).json({ error: 'Email already in use.' });
  const passwordHash = await User.hashPassword(String(password));
  const user = await User.create({ name: String(name).trim(), email: normalizedEmail, passwordHash, role, school: String(school).trim() });
  try {
    await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'user.create', targetType: 'user', targetId: user._id, summary: `Created ${user.name} (${user.email}) as ${user.role}` });
  } catch { /* audit must never break the action */ }
  res.status(201).json({ user: user.toPublic() });
});

// Admin: update role / active PATCH /api/users/:id
router.patch('/:id', requireRole('admin'), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const { role, active, name, school } = req.body || {};
  if (role !== undefined) {
    if (!['student', 'teacher', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
    user.role = role;
  }
  if (active !== undefined) user.active = !!active;
  if (name !== undefined) user.name = String(name).trim().slice(0, 120);
  if (school !== undefined) user.school = String(school).trim();
  await user.save();
  try {
    await AuditLog.create({
      actor: req.user._id, actorName: req.user.name,
      action: role !== undefined ? 'user.role' : active !== undefined ? 'user.status' : 'user.update',
      targetType: 'user', targetId: user._id,
      summary: `${user.name}: ${role !== undefined ? 'role -> ' + user.role : active !== undefined ? (user.active ? 'activated' : 'deactivated') : 'profile updated'}`,
    });
  } catch { /* audit must never break the action */ }
  res.json({ user: user.toPublic() });
});

// GET /api/users/:id/classes  (classes a user belongs to)
router.get('/:id/classes', async (req, res) => {
  const enrollments = await Enrollment.find({ user: req.params.id, status: 'active' }).populate('class').lean();
  const classes = enrollments.map(e => ({ ...e.class, myRole: e.role })).filter(c => c && !c.trashed);
  res.json({ items: classes });
});

module.exports = router;
