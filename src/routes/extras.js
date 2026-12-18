'use strict';

const express = require('express');
const { Class, Classwork, Submission, Enrollment, Rubric, AuditLog, Guardian, NotificationPreference, User } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { loadClass, requireClassTeacher, requireClassMember, isTeacherOf } = require('../middleware/classAccess');
const { toCsv } = require('../utils/csv');
const { streamTablePdf } = require('../utils/pdf');
const { storeUpload } = require('../utils/files');

const router = express.Router();
router.use(requireAuth);

// ---------- Rubric library ----------
router.get('/rubrics', async (req, res) => {
  const items = await Rubric.find({ $or: [{ owner: req.user._id }, { class: req.query.classId }] }).sort({ createdAt: -1 }).lean();
  res.json({ items });
});
router.post('/rubrics', async (req, res) => {
  const { name, criteria = [], classId, scored = true } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name required.' });
  const r = await Rubric.create({ name, criteria, scored, class: classId || null, owner: req.user._id });
  res.status(201).json({ rubric: r });
});
router.patch('/rubrics/:id', async (req, res) => {
  const r = await Rubric.findOne({ _id: req.params.id, owner: req.user._id });
  if (!r) return res.status(404).json({ error: 'Not found.' });
  if (req.body.name !== undefined) r.name = req.body.name;
  if (req.body.criteria !== undefined) r.criteria = req.body.criteria;
  await r.save(); res.json({ rubric: r });
});
router.delete('/rubrics/:id', async (req, res) => { await Rubric.deleteOne({ _id: req.params.id, owner: req.user._id }); res.json({ ok: true }); });

// apply a library rubric to classwork
router.post('/classwork/:id/apply-rubric', async (req, res) => {
  const cw = await Classwork.findById(req.params.id);
  if (!cw) return res.status(404).json({ error: 'Not found.' });
  const klass = await Class.findById(cw.class);
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const rubric = await Rubric.findById(req.body.rubricId);
  if (!rubric) return res.status(404).json({ error: 'Rubric not found.' });
  cw.rubric = { criteria: rubric.criteria };
  await cw.save();
  res.json({ classwork: cw });
});

// ---------- Comment bank ----------
router.get('/classes/:classId/comment-bank', loadClass, requireClassTeacher, async (req, res) => res.json({ items: req.class.commentBank || [] }));
router.post('/classes/:classId/comment-bank', loadClass, requireClassTeacher, async (req, res) => {
  const { label = '', text } = req.body || {}; if (!text) return res.status(400).json({ error: 'text required.' });
  req.class.commentBank.push({ label: String(label), text: String(text) }); await req.class.save();
  res.status(201).json({ items: req.class.commentBank });
});
router.delete('/classes/:classId/comment-bank/:index', loadClass, requireClassTeacher, async (req, res) => {
  req.class.commentBank.splice(Number(req.params.index), 1); await req.class.save(); res.json({ items: req.class.commentBank });
});

// ---------- Grading scale / weighted categories ----------
router.get('/classes/:classId/gradebook.weighted', loadClass, async (req, res) => {
  const klass = req.class;
  const teacher = await isTeacherOf(klass, req.user);
  const cats = (klass.gradingCategories || []).filter(c => (c.weight || 0) > 0);
  const cws = await Classwork.find({ class: klass._id, trashed: false, type: { $in: ['assignment', 'quiz'] }, state: 'published' }).lean();
  const enr = await Enrollment.find({ class: klass._id, role: 'student', status: 'active' }).populate('user', 'name email').lean();
  const subs = await Submission.find({ class: klass._id }).lean();
  const key = (a, b) => `${a}:${b}`;
  const subMap = new Map(subs.map(s => [key(s.classwork.toString(), s.student.toString()), s]));

  function catPercent(studentId, category) {
    const items = cws.filter(c => (c.gradingCategory || 'Uncategorized') === category);
    let earned = 0, possible = 0;
    for (const c of items) { const s = subMap.get(key(c._id.toString(), studentId)); if (s && s.status === 'excused') continue; possible += c.pointsPossible || 0; if (s && s.grade && typeof s.grade.points === 'number') earned += s.grade.points; }
    return possible ? (earned / possible) * 100 : null;
  }

  const rows = enr.filter(e => e.user).map(e => {
    const sid = e.user._id.toString();
    let totalWeight = 0, weighted = 0; const breakdown = [];
    if (cats.length) {
      for (const c of cats) { const pct = catPercent(sid, c.name); const w = c.weight || 0; if (pct !== null) { totalWeight += w; weighted += pct * w; } breakdown.push({ category: c.name, weight: w, percent: pct !== null ? Math.round(pct * 10) / 10 : null }); }
    } else {
      const pct = catPercent(sid, null); // not used
    }
    // fallback simple total if no categories
    let simpleEarned = 0, simplePossible = 0;
    for (const c of cws) { const s = subMap.get(key(c._id.toString(), sid)); if (s && s.status === 'excused') continue; simplePossible += c.pointsPossible || 0; if (s && s.grade && typeof s.grade.points === 'number') simpleEarned += s.grade.points; }
    const simplePercent = simplePossible ? Math.round((simpleEarned / simplePossible) * 1000) / 10 : null;
    const weightedPercent = totalWeight ? Math.round((weighted / totalWeight) * 10) / 10 : simplePercent;
    return { student: e.user, breakdown, weightedPercent, simplePercent, earned: simpleEarned, possible: simplePossible };
  });
  res.json({ gradingScale: klass.gradingScale || 'points', gradingCategories: klass.gradingCategories || [], rows, myRole: teacher ? 'teacher' : 'student' });
});

// letter grade mapping
function letterGrade(pct) { if (pct === null || pct === undefined) return null; if (pct >= 90) return 'A'; if (pct >= 80) return 'B'; if (pct >= 70) return 'C'; if (pct >= 60) return 'D'; return 'F'; }

// ---------- SIS / full grade export ----------
router.get('/classes/:classId/gradebook.sis.csv', loadClass, async (req, res) => {
  if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const klass = req.class;
  const cws = await Classwork.find({ class: klass._id, trashed: false, type: { $in: ['assignment', 'quiz'] }, state: 'published' }).lean();
  const enr = await Enrollment.find({ class: klass._id, role: 'student', status: 'active' }).populate('user', 'name email').lean();
  const subs = await Submission.find({ class: klass._id }).lean();
  const key = (a, b) => `${a}:${b}`; const subMap = new Map(subs.map(s => [key(s.classwork.toString(), s.student.toString()), s]));
  const headers = ['Student ID', 'Name', 'Email', 'Course Code', 'Course', 'Term', 'Final Percent', 'Letter', 'Status'];
  const rows = enr.filter(e => e.user).map(e => {
    const sid = e.user._id.toString(); let earned = 0, possible = 0;
    for (const c of cws) { const s = subMap.get(key(c._id.toString(), sid)); if (s && s.status === 'excused') continue; possible += c.pointsPossible || 0; if (s && s.grade && typeof s.grade.points === 'number') earned += s.grade.points; }
    const pct = possible ? Math.round((earned / possible) * 1000) / 10 : null;
    return [sid, e.user.name, e.user.email, klass.code || '', klass.title, '', pct !== null ? pct + '%' : '', letterGrade(pct) || '', 'active'];
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="${(klass.title || 'class').replace(/[^a-z0-9]+/gi, '_')}-grades-sis.csv"`);
  res.send(toCsv(headers, rows));
});

// ---------- Missing work ----------
router.get('/me/missing', async (req, res) => {
  const enr = await Enrollment.find({ user: req.user._id, status: 'active' }).select('class').lean();
  const classIds = enr.map(e => e.class);
  const cws = await Classwork.find({ class: { $in: classIds }, trashed: false, type: { $in: ['assignment', 'quiz'] }, state: 'published', dueAt: { $lt: new Date() } }).populate('class', 'title').lean();
  const mySubs = await Submission.find({ student: req.user._id }).select('classwork status').lean();
  const subMap = new Map(mySubs.map(s => [s.classwork.toString(), s.status]));
  const items = cws.filter(cw => {
    const st = subMap.get(cw._id.toString());
    return !st || st === 'assigned' || st === 'draft' || st === 'missing';
  }).map(cw => ({ ...cw, status: subMap.get(cw._id.toString()) || 'missing' }));
  res.json({ items });
});

// ---------- Student view (teacher sees app as a student would) ----------
router.get('/classes/:classId/as-student', loadClass, requireClassTeacher, async (req, res) => {
  // read-only snapshot of published content for the class
  const cws = await Classwork.find({ class: req.class._id, trashed: false, state: 'published' }).sort({ dueAt: 1 }).lean();
  res.json({ class: req.class, classwork: cws, note: 'Read-only student view.' });
});

// ---------- Copy class / reuse ----------
router.post('/classes/:classId/duplicate', loadClass, requireClassTeacher, async (req, res) => {
  const src = req.class;
  const copy = await Class.create({ title: `${src.title} (copy)`, code: src.code, section: src.section, description: src.description, room: src.room, color: src.color, owner: req.user._id, joinCode: await Class.generateJoinCode(), gradingScale: src.gradingScale, gradingCategories: src.gradingCategories, commentBank: src.commentBank });
  await Enrollment.create({ class: copy._id, user: req.user._id, role: 'teacher', status: 'active' });
  // copy classwork (not submissions)
  const cws = await Classwork.find({ class: src._id, trashed: false }).lean();
  for (const cw of cws) { const { _id, class: _c, createdAt, updatedAt, ...rest } = cw; await Classwork.create({ ...rest, class: copy._id, createdBy: req.user._id }); }
  await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'class.duplicate', targetType: 'Class', targetId: copy._id, class: copy._id, summary: `Duplicated ${src.title}` });
  res.status(201).json({ class: copy });
});

router.post('/classwork/:id/reuse', async (req, res) => {
  const cw = await Classwork.findById(req.params.id);
  if (!cw) return res.status(404).json({ error: 'Not found.' });
  const klass = await Class.findById(cw.class);
  if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
  const targetClassId = req.body.classId || cw.class;
  const target = await Class.findById(targetClassId);
  if (!target || !(await isTeacherOf(target, req.user))) return res.status(403).json({ error: 'Not allowed.' });
  const { _id, class: _c, createdAt, updatedAt, ...rest } = cw.toObject();
  const copy = await Classwork.create({ ...rest, class: targetClassId, createdBy: req.user._id, state: 'draft' });
  res.status(201).json({ classwork: copy });
});

// ---------- Roster sync (bulk CSV) ----------
router.post('/classes/:classId/roster/import', loadClass, requireClassTeacher, async (req, res) => {
  // accepts { members: [{email, name, role}] } or raw CSV string in `csv`
  let rows = [];
  if (Array.isArray(req.body.members)) rows = req.body.members;
  else if (typeof req.body.csv === 'string') {
    rows = req.body.csv.split(/\r?\n/).filter(Boolean).map(line => { const [email, name = '', role = 'student'] = line.split(',').map(s => s.trim()); return { email, name, role }; });
  }
  let added = 0;
  const created = [];
  for (const row of rows) {
    if (!row.email) continue;
    const role = String(row.role || 'student').toLowerCase() === 'teacher' ? 'teacher' : 'student';
    const email = String(row.email).trim().toLowerCase();
    let user = await User.findOne({ email });
    if (!user) {
      const password = String(row.password || '').trim() || (Math.random().toString(36).slice(2) + 'A1!');
      user = await User.create({ name: row.name || email, email, passwordHash: await User.hashPassword(password), role });
      created.push({ email: user.email, name: user.name, role: user.role, password });
    }
    const existing = await Enrollment.findOne({ class: req.class._id, user: user._id });
    if (!existing) { await Enrollment.create({ class: req.class._id, user: user._id, role, status: 'active' }); added++; }
    else if (existing.status === 'removed') { existing.status = 'active'; await existing.save(); added++; }
  }
  await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action: 'roster.import', class: req.class._id, summary: `Imported ${added}`, meta: { created: created.map(c => c.email) } });
  res.json({ ok: true, added, total: rows.length, created });
});

// ---------- Admin audit log ----------
// Printable audit report honoring the same filters as the list.
router.get('/admin/audit/export.pdf', requireRole('admin'), async (req, res) => {
  const { action = '', q = '', from = '', to = '' } = req.query;
  const filter = {};
  if (action) filter.action = action;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(new Date(to).getTime() + 86399999);
  }
  if (q) {
    const rx = new RegExp(String(q).replace(/[^a-zA-Z0-9@ ._-]/g, ''), 'i');
    filter.$or = [{ actorName: rx }, { summary: rx }, { action: rx }, { targetType: rx }];
  }
  const items = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(500).lean();
  streamTablePdf(res, {
    title: 'Audit log',
    subtitle: `${items.length} event${items.length === 1 ? '' : 's'}${action ? ' · action: ' + action : ''}${q ? ' · search: ' + q : ''}${from ? ' · from ' + from : ''}${to ? ' · to ' + to : ''}`,
    columns: [
      { label: 'When', width: 120 },
      { label: 'Actor', width: 110 },
      { label: 'Action', width: 120 },
      { label: 'Target', width: 80 },
      { label: 'Summary' },
    ],
    rows: items.map(i => [
      i.createdAt ? new Date(i.createdAt).toLocaleString() : '',
      i.actorName || 'System',
      i.action,
      i.targetType || '',
      i.summary || '',
    ]),
    filename: 'audit-log.pdf',
  });
});

router.get('/admin/audit', requireRole('admin'), async (req, res) => {
  const { action = '', q = '', limit = '200', from = '', to = '', page = '1' } = req.query;
  const filter = {};
  if (action) filter.action = action;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(new Date(to).getTime() + 86399999); // inclusive end date
  }
  if (q) {
    const rx = new RegExp(String(q).replace(/[^a-zA-Z0-9@ ._-]/g, ''), 'i');
    filter.$or = [{ actorName: rx }, { summary: rx }, { action: rx }, { targetType: rx }];
  }
  const cap = Math.min(500, Math.max(1, parseInt(limit, 10) || 200));
  const skip = (Math.max(1, parseInt(page, 10) || 1) - 1) * cap;
  const [items, actions, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(cap).lean(),
    AuditLog.distinct('action'),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ items, actions: actions.sort(), total, page: Math.max(1, parseInt(page, 10) || 1), limit: cap });
});

// ---------- Guardians ----------
// Access: the user themselves, an admin, or a teacher who shares an active class with the student.
async function canManageGuardians(targetId, requester) {
  if (String(targetId) === String(requester._id)) return true;
  if (requester.role === 'admin') return true;
  const [studentEnr, teacherEnr] = await Promise.all([
    Enrollment.find({ user: targetId, status: 'active' }).select('class').lean(),
    Enrollment.find({ user: requester._id, status: 'active', role: 'teacher' }).select('class').lean(),
  ]);
  const ids = new Set(studentEnr.map(e => String(e.class)));
  return teacherEnr.some(e => ids.has(String(e.class)));
}
async function requireGuardianAccess(req, res, next) {
  try {
    if (!(await canManageGuardians(req.params.id, req.user))) return res.status(403).json({ error: 'Not allowed to manage guardians for this user.' });
    return next();
  } catch (err) { return next(err); }
}
function guardianFields(body) {
  const out = {};
  if (body.guardianName !== undefined) out.guardianName = String(body.guardianName).trim().slice(0, 120);
  if (body.guardianEmail !== undefined) out.guardianEmail = String(body.guardianEmail).trim().toLowerCase().slice(0, 200);
  if (body.canViewGrades !== undefined) out.canViewGrades = !!body.canViewGrades;
  if (body.notifyDigest !== undefined) out.notifyDigest = !!body.notifyDigest;
  return out;
}
async function logGuardian(req, action, summary, targetId) {
  await AuditLog.create({ actor: req.user._id, actorName: req.user.name, action, targetType: 'guardian', targetId: targetId || req.params.id, summary });
}
router.get('/users/:id/guardians', requireGuardianAccess, async (req, res) => {
  const items = await Guardian.find({ user: req.params.id }).sort({ createdAt: -1 }).lean();
  res.json({ items });
});
router.post('/users/:id/guardians', requireGuardianAccess, async (req, res) => {
  const fields = guardianFields(req.body || {});
  if (!fields.guardianName && !fields.guardianEmail) return res.status(400).json({ error: 'Enter a guardian name or email.' });
  const g = await Guardian.create({ user: req.params.id, ...fields });
  await logGuardian(req, 'guardian.add', `Added guardian ${fields.guardianEmail || fields.guardianName}`, g._id);
  res.status(201).json({ guardian: g });
});
router.patch('/users/:id/guardians/:guardianId', requireGuardianAccess, async (req, res) => {
  const g = await Guardian.findOne({ _id: req.params.guardianId, user: req.params.id });
  if (!g) return res.status(404).json({ error: 'Guardian not found.' });
  Object.assign(g, guardianFields(req.body || {}));
  await g.save();
  await logGuardian(req, 'guardian.update', `Updated guardian ${g.guardianEmail || g.guardianName}`, g._id);
  res.json({ guardian: g });
});
router.delete('/users/:id/guardians/:guardianId', requireGuardianAccess, async (req, res) => {
  const g = await Guardian.findOne({ _id: req.params.guardianId, user: req.params.id });
  if (!g) return res.status(404).json({ error: 'Guardian not found.' });
  await g.deleteOne();
  await logGuardian(req, 'guardian.remove', `Removed guardian ${g.guardianEmail || g.guardianName}`, g._id);
  res.json({ ok: true });
});

// ---------- Notification preferences ----------
router.get('/me/notification-preferences', async (req, res) => { const p = await NotificationPreference.findOne({ user: req.user._id }).lean(); res.json({ preferences: p || { user: req.user._id, types: {}, email: false, digest: true } }); });
router.patch('/me/notification-preferences', async (req, res) => { const p = await NotificationPreference.findOneAndUpdate({ user: req.user._id }, { ...req.body, user: req.user._id }, { upsert: true, new: true }); res.json({ preferences: p }); });

// ---------- ICS calendar export ----------
router.get('/calendar.ics', async (req, res) => {
  const enr = await Enrollment.find({ user: req.user._id, status: 'active' }).select('class').lean();
  const classIds = enr.map(e => e.class);
  const owned = await Class.find({ owner: req.user._id }).select('_id').lean();
  const all = [...new Set([...classIds.map(String), ...owned.map(o => o._id.toString())])];
  const cws = await Classwork.find({ class: { $in: all }, trashed: false, state: 'published', dueAt: { $ne: null } }).populate('class', 'title').lean();
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Classroom Studio//EN'];
  const fmt = d => new Date(d).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  for (const cw of cws) {
    lines.push('BEGIN:VEVENT', `UID:${cw._id}@classroom-studio`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(cw.dueAt)}`, `DTEND:${fmt(cw.dueAt)}`, `SUMMARY:${(cw.title || '').replace(/\n/g, ' ')}`, `DESCRIPTION:${(cw.class?.title || '')} due`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="classroom.ics"'); res.send(lines.join('\r\n'));
});

module.exports = router;
