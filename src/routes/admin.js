'use strict';

const express = require('express');
const mongoose = require('mongoose');
const {
  User, Class, Enrollment, Classwork, Submission, Conversation, Message,
  Upload, AuditLog, NotificationPreference, SupportTicket, Comment,
} = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getSettings, updateSettings } = require('../utils/settings');
const { notify } = require('../utils/notify');
const { streamTablePdf } = require('../utils/pdf');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escapeRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
const toCsv = (rows) => rows.map(r => r.map(csvCell).join(',')).join('\r\n');

async function logAdmin(req, action, summary, targetType = '', targetId = null) {
  try {
    await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action, targetType, targetId, summary });
  } catch { /* audit must never break the action */ }
}

// ---------- Overview ----------
router.get('/overview', async (req, res) => {
  const since7 = new Date(Date.now() - 7 * 864e5);
  const since30 = new Date(Date.now() - 30 * 864e5);
  const [
    usersByRole, inactiveUsers, classesActive, classesArchived, classesTrashed,
    enrollments, classworkCount, submissionsByStatus, conversations, messages,
    uploadStats, storageByContext, recentAudit, newUsers7, newUsers30, newClasses30, active7,
    neverLoggedIn, recentSignups, supportOpen, supportRecent, topClassRows, signupRows,
  ] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
    User.countDocuments({ active: false }),
    Class.countDocuments({ trashed: false, archived: false }),
    Class.countDocuments({ trashed: false, archived: true }),
    Class.countDocuments({ trashed: true }),
    Enrollment.countDocuments({ status: 'active' }),
    Classwork.countDocuments({ trashed: false }),
    Submission.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Conversation.countDocuments(),
    Message.countDocuments({ deleted: false }),
    Upload.aggregate([{ $group: { _id: null, n: { $sum: 1 }, bytes: { $sum: '$size' } } }]),
    Upload.aggregate([{ $group: { _id: '$context', n: { $sum: 1 }, bytes: { $sum: '$size' } } }, { $sort: { bytes: -1 } }]),
    AuditLog.find({}).sort({ createdAt: -1 }).limit(12).lean(),
    User.countDocuments({ createdAt: { $gte: since7 } }),
    User.countDocuments({ createdAt: { $gte: since30 } }),
    Class.countDocuments({ createdAt: { $gte: since30 } }),
    User.countDocuments({ lastLoginAt: { $gte: since7 } }),
    User.countDocuments({ lastLoginAt: null }),
    User.find({}).sort({ createdAt: -1 }).limit(6).select('name email role createdAt active').lean(),
    SupportTicket.countDocuments({ status: 'open' }),
    SupportTicket.find({}).sort({ createdAt: -1 }).limit(5).select('subject name role status createdAt').lean(),
    Enrollment.aggregate([
      { $match: { status: 'active', role: 'student' } },
      { $group: { _id: '$class', students: { $sum: 1 } } },
      { $sort: { students: -1 } },
      { $limit: 5 },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, n: { $sum: 1 } } },
    ]),
  ]);

  // Top classes (by active students) with their owners.
  const topClassDocs = await Class.find({ _id: { $in: topClassRows.map(r => r._id) }, trashed: false }).populate('owner', 'name').lean();
  const topClasses = topClassRows.map(row => {
    const c = topClassDocs.find(x => String(x._id) === String(row._id));
    return c ? { _id: c._id, title: c.title, archived: c.archived, students: row.students, ownerName: c.owner ? c.owner.name : '' } : null;
  }).filter(Boolean);

  // Signups for the last 6 months (including empty months).
  const monthCounts = new Map(signupRows.map(r => [r._id, r.n]));
  const now = new Date();
  const signupsByMonth = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    return { month: d.toLocaleDateString(undefined, { month: 'short' }), count: monthCounts.get(key) || 0 };
  });

  const byRole = { student: 0, teacher: 0, admin: 0 };
  for (const r of usersByRole) byRole[r._id] = r.n;
  const totalUsers = byRole.student + byRole.teacher + byRole.admin;
  const subStatus = {};
  for (const s of submissionsByStatus) subStatus[s._id] = s.n;
  const totalSubs = Object.values(subStatus).reduce((a, b) => a + b, 0);
  const storage = uploadStats[0] || { n: 0, bytes: 0 };

  res.json({
    users: { total: totalUsers, ...byRole, inactive: inactiveUsers, activeLast7Days: active7, newLast7Days: newUsers7, newLast30Days: newUsers30 },
    classes: { active: classesActive, archived: classesArchived, trashed: classesTrashed, total: classesActive + classesArchived + classesTrashed, newLast30Days: newClasses30 },
    enrollments,
    classwork: classworkCount,
    submissions: { total: totalSubs, byStatus: subStatus, graded: (subStatus.returned || 0) },
    conversations,
    messages,
    storage: {
      files: storage.n,
      bytes: storage.bytes,
      byContext: storageByContext.map(s => ({ context: s._id || 'other', files: s.n, bytes: s.bytes })),
    },
    needsAttention: {
      inactiveUsers: inactiveUsers,
      neverLoggedIn,
      trashedClasses: classesTrashed,
      archivedClasses: classesArchived,
      openSupport: supportOpen,
    },
    support: { open: supportOpen, recent: supportRecent },
    topClasses,
    signupsByMonth,
    recentSignups,
    recentAudit,
    system: {
      dbState: mongoose.connection.readyState, // 1 = connected
      uptimeSeconds: Math.round(process.uptime()),
      node: process.version,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
    },
  });
});

// ---------- User directory ----------
router.get('/users', async (req, res) => {
  const { role = '', status = '', page = '1', limit = '25', sort = 'recent' } = req.query;
  const q = String(req.query.q || '').trim();
  const filter = {};
  if (role) filter.role = role;
  if (status === 'active') filter.active = { $ne: false };
  if (status === 'inactive') filter.active = false;
  if (status === 'never') filter.lastLoginAt = null;
  if (q) {
    const rx = new RegExp(escapeRx(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { school: rx }];
  }
  const per = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const skip = (Math.max(1, parseInt(page, 10) || 1) - 1) * per;
  const sortMap = {
    recent: { createdAt: -1 },
    name: { name: 1 },
    lastLogin: { lastLoginAt: -1 },
    role: { role: 1, name: 1 },
  };
  // One aggregate replaces four count queries; counts are global (not filtered).
  const [items, total, statAgg] = await Promise.all([
    User.find(filter).select('name email role active school bio lastLoginAt createdAt avatarColor avatarUpload').sort(sortMap[sort] || sortMap.recent).skip(skip).limit(per).lean(),
    User.countDocuments(filter),
    User.aggregate([{ $group: {
      _id: null,
      student: { $sum: { $cond: [{ $eq: ['$role', 'student'] }, 1, 0] } },
      teacher: { $sum: { $cond: [{ $eq: ['$role', 'teacher'] }, 1, 0] } },
      admin: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } },
      inactive: { $sum: { $cond: [{ $eq: ['$active', false] }, 1, 0] } },
    } }]),
  ]);
  const s = statAgg[0] || { student: 0, teacher: 0, admin: 0, inactive: 0 };
  const counts = { total: s.student + s.teacher + s.admin, student: s.student, teacher: s.teacher, admin: s.admin, inactive: s.inactive };

  // Count active class memberships (as member) and owned classes for the page.
  const ids = items.map(u => u._id);
  const [memberCounts, ownerCounts] = await Promise.all([
    Enrollment.aggregate([{ $match: { user: { $in: ids }, status: 'active' } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
    Class.aggregate([{ $match: { owner: { $in: ids }, trashed: false } }, { $group: { _id: '$owner', n: { $sum: 1 } } }]),
  ]);
  const mMap = new Map(memberCounts.map(c => [String(c._id), c.n]));
  const oMap = new Map(ownerCounts.map(c => [String(c._id), c.n]));
  const enriched = items.map(u => ({ ...u, classCount: mMap.get(String(u._id)) || 0, ownedClassCount: oMap.get(String(u._id)) || 0 }));

  res.json({ items: enriched, total, counts, page: Math.max(1, parseInt(page, 10) || 1), limit: per, pages: Math.max(1, Math.ceil(total / per)) });
});

// CSV export of the full directory. (Registered before /users/:id so the
// literal path wins in Express matching.)
router.get('/users/export.csv', async (req, res) => {
  const users = await User.find({}).select('name email role active school lastLoginAt createdAt').sort({ name: 1 }).lean();
  const rows = [['name', 'email', 'role', 'active', 'school', 'lastLoginAt', 'createdAt']];
  for (const u of users) rows.push([u.name, u.email, u.role, u.active !== false, u.school || '', u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : '', u.createdAt ? new Date(u.createdAt).toISOString() : '']);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="users.csv"');
  res.send(toCsv(rows));
});

// Printable user directory (PDF).
router.get('/users/export.pdf', async (req, res) => {
  const users = await User.find({}).select('name email role active school lastLoginAt').sort({ name: 1 }).lean();
  streamTablePdf(res, {
    title: 'User directory',
    subtitle: users.length + ' accounts',
    columns: [
      { label: 'Name', width: 150 },
      { label: 'Email', width: 200 },
      { label: 'Role', width: 70 },
      { label: 'Status', width: 60 },
      { label: 'School', width: 130 },
      { label: 'Last login', width: 110 },
    ],
    rows: users.map(u => [u.name, u.email, u.role, u.active === false ? 'inactive' : 'active', u.school || '', u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : 'never']),
    filename: 'users.pdf',
  });
});

// Per-user detail: profile, classes, recent activity.
router.get('/users/:id', async (req, res) => {
  const user = await User.findById(req.params.id).select('name email role active school bio lastLoginAt createdAt avatarColor').lean();
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const [enrollments, owned, recentAudit] = await Promise.all([
    Enrollment.find({ user: user._id, status: 'active' }).populate('class', 'title archived trashed').lean(),
    Class.countDocuments({ owner: user._id, trashed: false }),
    AuditLog.find({ actor: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  res.json({
    user, ownedClasses: owned, recentAudit,
    classes: enrollments.filter(e => e.class && !e.class.trashed).map(e => ({ _id: e.class._id, title: e.class.title, role: e.role, archived: !!e.class.archived })),
  });
});

// CSV import: name,email,password,role,school (header optional).
router.post('/users/import', async (req, res) => {
  const { csv = '' } = req.body || {};
  const lines = String(csv).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return res.status(400).json({ error: 'CSV is empty.' });
  if (/^name\s*,\s*email/i.test(lines[0])) lines.shift();

  let created = 0; const skipped = []; const errors = [];
  for (const [i, line] of lines.entries()) {
    // Simple CSV split that tolerates quoted fields.
    const cols = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(c => c.replace(/,$/, '')).map(c => c.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
    const [name, email, password, role = 'student', school = ''] = cols;
    if (!name || !email || !password) { errors.push({ line: i + 1, error: 'name, email and password are required' }); continue; }
    if (!EMAIL_RE.test(email)) { errors.push({ line: i + 1, error: `invalid email: ${email}` }); continue; }
    if (String(password).length < 8) { errors.push({ line: i + 1, error: `password too short for ${email}` }); continue; }
    const finalRole = ['student', 'teacher', 'admin'].includes(role) ? role : 'student';
    const normalized = String(email).toLowerCase().trim();
    // eslint-disable-next-line no-await-in-loop
    if (await User.findOne({ email: normalized })) { skipped.push(normalized); continue; }
    // eslint-disable-next-line no-await-in-loop
    const passwordHash = await User.hashPassword(String(password));
    // eslint-disable-next-line no-await-in-loop
    await User.create({ name: String(name).trim(), email: normalized, passwordHash, role: finalRole, school: String(school).trim() });
    created += 1;
  }
  await logAdmin(req, 'user.import', `Imported ${created} users (${skipped.length} skipped, ${errors.length} errors)`);
  res.json({ created, skipped, errors });
});

// Reset a user's password (admin action).
router.post('/users/:id/reset-password', async (req, res) => {
  const { password } = req.body || {};
  if (!password || String(password).length < 8) return res.status(400).json({ error: 'password (min 8 chars) is required.' });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  user.passwordHash = await User.hashPassword(String(password));
  await user.save();
  await logAdmin(req, 'user.resetPassword', `Reset password for ${user.email}`, 'user', user._id);
  res.json({ ok: true });
});

// Bulk activate/deactivate or change role.
router.post('/users/bulk', async (req, res) => {
  const { ids = [], action, role } = req.body || {};
  const cleanIds = [...new Set((ids || []).map(String))].filter(id => mongoose.isValidObjectId(id));
  if (!cleanIds.length) return res.status(400).json({ error: 'ids are required.' });

  if (action === 'activate' || action === 'deactivate') {
    const active = action === 'activate';
    const result = await User.updateMany({ _id: { $in: cleanIds } }, { active });
    await logAdmin(req, 'user.bulk', `${active ? 'Activated' : 'Deactivated'} ${result.modifiedCount} accounts`);
    return res.json({ updated: result.modifiedCount });
  }

  if (action === 'role') {
    if (!['student', 'teacher', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
    if (cleanIds.includes(String(req.user._id)) && role !== 'admin') return res.status(400).json({ error: 'You cannot change your own role.' });
    if (role !== 'admin') {
      const adminsAffected = await User.countDocuments({ _id: { $in: cleanIds }, role: 'admin' });
      const otherAdmins = await User.countDocuments({ role: 'admin', active: true, _id: { $nin: cleanIds } });
      if (adminsAffected > 0 && otherAdmins === 0) return res.status(400).json({ error: 'That would remove the last admin.' });
    }
    const result = await User.updateMany({ _id: { $in: cleanIds } }, { role });
    await logAdmin(req, 'user.bulk', `Changed role of ${result.modifiedCount} accounts to ${role}`);
    return res.json({ updated: result.modifiedCount });
  }

  return res.status(400).json({ error: 'action must be activate, deactivate, or role.' });
});

// Guarded account deletion.
router.delete('/users/:id', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (String(user._id) === String(req.user._id)) return res.status(400).json({ error: 'You cannot delete your own account.' });
  const owned = await Class.countDocuments({ owner: user._id, trashed: false });
  if (owned > 0) return res.status(409).json({ error: `This user owns ${owned} class(es). Transfer ownership first.`, ownedClasses: owned });
  if (user.role === 'admin') {
    const otherAdmins = await User.countDocuments({ role: 'admin', active: true, _id: { $ne: user._id } });
    if (otherAdmins === 0) return res.status(400).json({ error: 'Cannot delete the last active admin.' });
  }
  await Promise.all([
    Enrollment.deleteMany({ user: user._id }),
    NotificationPreference.deleteMany({ user: user._id }),
  ]);
  await user.deleteOne();
  await logAdmin(req, 'user.delete', `Deleted account ${user.email}`, 'user', user._id);
  res.json({ ok: true });
});

// ---------- Classes oversight ----------
router.get('/classes', async (req, res) => {
  const { state: clsState = 'all', q = '', page = '1', limit = '25', sort = 'recent', owner = '' } = req.query;
  const filter = {};
  if (clsState === 'active') Object.assign(filter, { trashed: false, archived: false });
  else if (clsState === 'archived') Object.assign(filter, { trashed: false, archived: true });
  else if (clsState === 'trashed') filter.trashed = true;
  else filter.trashed = { $in: [true, false] };
  if (q) filter.title = new RegExp(escapeRx(q), 'i');
  if (owner) filter.owner = owner; // all classes of one person
  const per = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const skip = (Math.max(1, parseInt(page, 10) || 1) - 1) * per;
  const [items, total, activeCount, archivedCount, trashedCount] = await Promise.all([
    Class.find(filter).populate('owner', 'name email').sort({ recent: { updatedAt: -1 }, name: { title: 1 }, oldest: { updatedAt: 1 } }[sort] || { updatedAt: -1 }).skip(skip).limit(per).lean(),
    Class.countDocuments(filter),
    Class.countDocuments({ trashed: false, archived: false }),
    Class.countDocuments({ trashed: false, archived: true }),
    Class.countDocuments({ trashed: true }),
  ]);
  const counts = { active: activeCount, archived: archivedCount, trashed: trashedCount, total: activeCount + archivedCount + trashedCount };
  const ids = items.map(c => c._id);
  const [members, cwCounts] = await Promise.all([
    Enrollment.aggregate([
      { $match: { class: { $in: ids }, status: 'active' } },
      { $group: { _id: { class: '$class', role: '$role' }, n: { $sum: 1 } } },
    ]),
    Classwork.aggregate([{ $match: { class: { $in: ids }, trashed: false } }, { $group: { _id: '$class', n: { $sum: 1 } } }]),
  ]);
  const memberMap = {};
  for (const m of members) {
    const key = String(m._id.class);
    if (!memberMap[key]) memberMap[key] = { students: 0, teachers: 0 };
    memberMap[key][m._id.role === 'student' ? 'students' : 'teachers'] = m.n;
  }
  const cwMap = new Map(cwCounts.map(c => [String(c._id), c.n]));
  res.json({
    items: items.map(c => ({ ...c, counts: memberMap[String(c._id)] || { students: 0, teachers: 0 }, classworkCount: cwMap.get(String(c._id)) || 0 })),
    counts,
    total, page: Math.max(1, parseInt(page, 10) || 1), limit: per, pages: Math.max(1, Math.ceil(total / per)),
  });
});

// CSV export of every class (all states).
router.get('/classes/export.csv', async (req, res) => {
  const classes = await Class.find({}).populate('owner', 'name email').sort({ title: 1 }).lean();
  const ids = classes.map(c => c._id);
  const counts = await Enrollment.aggregate([
    { $match: { class: { $in: ids }, status: 'active' } },
    { $group: { _id: { class: '$class', role: '$role' }, n: { $sum: 1 } } },
  ]);
  const map = {};
  for (const c of counts) {
    const k = String(c._id.class);
    if (!map[k]) map[k] = { students: 0, teachers: 0 };
    map[k][c._id.role === 'student' ? 'students' : 'teachers'] = c.n;
  }
  const rows = [['title', 'section', 'code', 'joinCode', 'ownerName', 'ownerEmail', 'students', 'teachers', 'state', 'createdAt']];
  for (const c of classes) {
    const n = map[String(c._id)] || { students: 0, teachers: 0 };
    rows.push([c.title, c.section || '', c.code || '', c.joinCode || '', c.owner ? c.owner.name : '', c.owner ? c.owner.email : '', n.students, n.teachers, c.trashed ? 'trashed' : c.archived ? 'archived' : 'active', c.createdAt ? new Date(c.createdAt).toISOString() : '']);
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="classes.csv"');
  res.send(toCsv(rows));
});

// Printable class directory (PDF).
router.get('/classes/export.pdf', async (req, res) => {
  const classes = await Class.find({}).populate('owner', 'name').sort({ title: 1 }).lean();
  const ids = classes.map(c => c._id);
  const counts = await Enrollment.aggregate([
    { $match: { class: { $in: ids }, status: 'active' } },
    { $group: { _id: { class: '$class', role: '$role' }, n: { $sum: 1 } } },
  ]);
  const map = {};
  for (const c of counts) {
    const k = String(c._id.class);
    if (!map[k]) map[k] = { students: 0, teachers: 0 };
    map[k][c._id.role === 'student' ? 'students' : 'teachers'] = c.n;
  }
  const cwCounts = await Classwork.aggregate([{ $match: { class: { $in: ids }, trashed: false } }, { $group: { _id: '$class', n: { $sum: 1 } } }]);
  const cwMap = new Map(cwCounts.map(c => [String(c._id), c.n]));
  streamTablePdf(res, {
    title: 'Class directory',
    subtitle: `${classes.length} classes`,
    columns: [
      { label: 'Class', width: 210 },
      { label: 'Owner', width: 130 },
      { label: 'Code', width: 70 },
      { label: 'Students', width: 60 },
      { label: 'Teachers', width: 60 },
      { label: 'Classwork', width: 65 },
      { label: 'State', width: 60 },
    ],
    rows: classes.map(c => {
      const n = map[String(c._id)] || { students: 0, teachers: 0 };
      return [c.title, c.owner ? c.owner.name : '-', c.joinCode || '', n.students, n.teachers, cwMap.get(String(c._id)) || 0, c.trashed ? 'trashed' : c.archived ? 'archived' : 'active'];
    }),
    filename: 'classes.pdf',
  });
});

// Transfer class ownership (keeps the previous owner as a co-teacher).
router.post('/classes/:id/transfer', async (req, res) => {
  const { newOwnerId } = req.body || {};
  const klass = await Class.findById(req.params.id);
  if (!klass) return res.status(404).json({ error: 'Class not found.' });
  const newOwner = await User.findById(newOwnerId);
  if (!newOwner) return res.status(404).json({ error: 'New owner not found.' });
  if (!['teacher', 'admin'].includes(newOwner.role)) return res.status(400).json({ error: 'New owner must be a teacher or admin.' });
  const previousOwner = klass.owner;
  klass.owner = newOwner._id;
  await klass.save();
  const upsert = (userId) => Enrollment.findOneAndUpdate(
    { class: klass._id, user: userId },
    { status: 'active', role: 'teacher', joinedAt: new Date() },
    { upsert: true, new: true }
  );
  await Promise.all([upsert(newOwner._id), upsert(previousOwner)]);
  await logAdmin(req, 'class.transfer', `Transferred "${klass.title}" to ${newOwner.name}`, 'class', klass._id);
  res.json({ class: klass });
});

// Run the due-date reminder sweep immediately (it normally runs every 15 min).
router.post('/reminders/run', async (req, res) => {
  const { sendDueReminders } = require('../utils/reminders');
  const result = await sendDueReminders();
  await logAdmin(req, 'reminders.run', `Sent ${result.sent} due-date reminder(s)`);
  res.json(result);
});

// Send the daily digest now (normally runs hourly, at most once per user per day).
router.post('/digest/run', async (req, res) => {
  const { sendDigests } = require('../utils/digests');
  const result = await sendDigests();
  await logAdmin(req, 'digest.run', `Sent ${result.sent} digest email(s)`);
  res.json(result);
});

// ---------- Support inbox ----------
router.get('/support', async (req, res) => {
  const { status = '' } = req.query;
  const filter = status ? { status } : {};
  const [items, open, resolved] = await Promise.all([
    SupportTicket.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
    SupportTicket.countDocuments({ status: 'open' }),
    SupportTicket.countDocuments({ status: 'resolved' }),
  ]);
  res.json({ items, counts: { open, resolved } });
});

router.patch('/support/:id', async (req, res) => {
  const { status, reply } = req.body || {};
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });
  if (status && ['open', 'resolved'].includes(status)) {
    ticket.status = status;
    ticket.resolvedAt = status === 'resolved' ? new Date() : undefined;
  }
  if (reply !== undefined && String(reply).trim()) {
    ticket.reply = String(reply).trim().slice(0, 5000);
    ticket.repliedBy = req.user._id;
    ticket.repliedAt = new Date();
    await notify(ticket.user, { type: 'system', title: 'Reply to your support request', body: ticket.reply.slice(0, 140), link: '/help' });
  }
  await ticket.save();
  await logAdmin(req, 'support.update', `Support "${ticket.subject}" -> ${ticket.status}`, 'support', ticket._id);
  res.json({ ticket });
});

// Send a test email so admins can confirm SMTP settings.
router.post('/test-email', async (req, res) => {
  const to = String((req.body && req.body.to) || req.user.email).trim();
  const { sendMail, isConfigured } = require('../utils/mail');
  if (!isConfigured()) return res.status(400).json({ error: 'SMTP is not configured. Add SMTP_HOST (and credentials) to .env, then restart the server.' });
  const result = await sendMail({
    to,
    subject: 'Classroom Studio test email',
    text: 'This is a test email from Classroom Studio. If you received it, mail delivery is working.',
    html: '<p>This is a test email from <strong>Classroom Studio</strong>.</p><p>If you received it, mail delivery is working.</p>',
  });
  if (!result.sent) return res.status(502).json({ error: 'The mail server rejected the message. Check your SMTP settings and server logs.' });
  res.json({ ok: true, to });
});

// ---------- Workspace settings ----------
router.get('/settings', async (req, res) => {
  res.json({ settings: await getSettings() });
});
router.patch('/settings', async (req, res) => {
  const settings = await updateSettings(req.body || {});
  await logAdmin(req, 'settings.update', 'Updated workspace settings');
  res.json({ settings });
});

// ---------- Class comments moderation ----------
// Removes stale/old class comment data (optionally scoped to one class).
router.post('/comments/clear', async (req, res) => {
  const filter = {};
  if (req.body && req.body.classId) filter.class = req.body.classId;
  const result = await Comment.deleteMany(filter);
  await logAdmin(req, 'comment.clear', `Cleared ${result.deletedCount} class comment(s)`, 'comment');
  res.json({ deleted: result.deletedCount });
});

module.exports = router;
