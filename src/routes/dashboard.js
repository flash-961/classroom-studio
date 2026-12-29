'use strict';

const express = require('express');
const {
  Class, Enrollment, Classwork, Submission, Group, Notification, Message, Conversation, ExtensionRequest,
} = require('../models');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// Classes the user owns or is actively enrolled in (not trashed), with counts.
async function myClasses(user) {
  const [enr, owned] = await Promise.all([
    Enrollment.find({ user: user._id, status: 'active' }).lean(),
    Class.find({ owner: user._id, trashed: false }).select('_id').lean(),
  ]);
  const ids = [...new Set([...enr.map(e => String(e.class)), ...owned.map(o => String(o._id))])];
  const classes = await Class.find({ _id: { $in: ids }, trashed: false }).populate('owner', 'name email').sort({ title: 1 }).lean();
  const roleByClass = new Map(enr.map(e => [String(e.class), e.role]));
  const userArchived = new Set(enr.filter(e => e.archived).map(e => String(e.class)));

  const counts = await Enrollment.aggregate([
    { $match: { class: { $in: classes.map(c => c._id) }, status: 'active' } },
    { $group: { _id: { class: '$class', role: '$role' }, n: { $sum: 1 } } },
  ]);
  const countMap = {};
  for (const c of counts) {
    const k = String(c._id.class);
    if (!countMap[k]) countMap[k] = { students: 0, teachers: 0 };
    countMap[k][c._id.role === 'student' ? 'students' : 'teachers'] = c.n;
  }

  return classes.map(c => {
    const n = countMap[String(c._id)] || { students: 0, teachers: 0 };
    const ownerId = c.owner && c.owner._id ? c.owner._id : c.owner;
    return {
      _id: c._id, title: c.title, section: c.section, room: c.room, code: c.code, color: c.color,
      joinCode: c.joinCode, archived: c.archived, owner: ownerId,
      ownerName: c.owner && c.owner.name ? c.owner.name : '',
      myRole: String(ownerId) === String(user._id) ? 'teacher' : (roleByClass.get(String(c._id)) || 'student'),
      studentCount: n.students, teacherCount: n.teachers, memberCount: n.students + n.teachers,
      userArchived: userArchived.has(String(c._id)),
    };
  });
}

async function unreadCounts(userId) {
  const convs = await Conversation.find({ participants: userId }).select('_id').lean();
  const [notifications, messages] = await Promise.all([
    Notification.countDocuments({ user: userId, read: false }),
    Message.countDocuments({ conversation: { $in: convs.map(c => c._id) }, sender: { $ne: userId }, readBy: { $ne: userId }, deleted: false }),
  ]);
  return { notifications, messages };
}

// Is a classwork item assigned to this student? (all students, explicit list, or group)
function isAssignedTo(cw, studentId, myGroupIds) {
  const direct = !cw.assignedTo || cw.assignedTo.length === 0;
  const group = !cw.assignedGroups || cw.assignedGroups.length === 0;
  if (direct && group) return true;
  if (!direct && cw.assignedTo.some(id => String(id) === String(studentId))) return true;
  if (!group && cw.assignedGroups.some(id => myGroupIds.has(String(id)))) return true;
  return false;
}

// Latest approved extension per classwork for a student.
async function extensionDueMap(studentId, classworkIds) {
  if (!classworkIds.length) return new Map();
  const exts = await ExtensionRequest.find({ student: studentId, classwork: { $in: classworkIds }, status: 'approved' })
    .select('classwork extendedDueAt').lean();
  const map = new Map();
  for (const e of exts) {
    if (!e.extendedDueAt) continue;
    const k = String(e.classwork);
    const prev = map.get(k);
    if (!prev || new Date(e.extendedDueAt) > new Date(prev)) map.set(k, e.extendedDueAt);
  }
  return map;
}

function effectiveDueFor(cw, extMap) {
  const ext = extMap.get(String(cw._id));
  if (!ext) return cw.dueAt || null;
  if (!cw.dueAt) return ext;
  return new Date(ext) > new Date(cw.dueAt) ? ext : cw.dueAt;
}

// GET /api/me/profile  (summary numbers for the profile page)
router.get('/profile', async (req, res) => {
  const user = req.user;
  const classes = (await myClasses(user)).filter(c => !c.archived && !c.userArchived);
  const classIds = classes.map(c => c._id);
  const unread = await unreadCounts(user._id);

  let stats;
  if (user.role === 'teacher' || user.role === 'admin') {
    const [students, toReview] = await Promise.all([
      Enrollment.countDocuments({ class: { $in: classIds }, role: 'student', status: 'active' }),
      Submission.countDocuments({ class: { $in: classIds }, status: 'submitted' }),
    ]);
    stats = [{ label: 'Classes', value: classes.length }, { label: 'Students', value: students }, { label: 'To review', value: toReview }];
  } else {
    const cws = await Classwork.find({ class: { $in: classIds }, trashed: false, state: 'published', type: { $ne: 'material' } }).select('_id pointsPossible').lean();
    const subs = await Submission.find({ student: user._id, classwork: { $in: cws.map(c => c._id) } }).lean();
    const byCw = new Map(cws.map(c => [String(c._id), c]));
    let earned = 0;
    let possible = 0;
    for (const s of subs) {
      const cw = byCw.get(String(s.classwork));
      if (s.grade && s.grade.points !== undefined && cw && cw.pointsPossible > 0) { earned += s.grade.points; possible += cw.pointsPossible; }
    }
    const turnedIn = subs.filter(s => ['submitted', 'returned'].includes(s.status)).length;
    stats = [
      { label: 'Classes', value: classes.length },
      { label: 'Turned in', value: turnedIn },
      { label: 'Average', value: possible > 0 ? Math.round((earned / possible) * 1000) / 10 + '%' : '—' },
    ];
  }

  res.json({
    stats,
    unread,
    account: { email: user.email, role: user.role, school: user.school, createdAt: user.createdAt, lastLoginAt: user.lastLoginAt, active: user.active },
  });
});

// GET /api/me/todo  -> outstanding classwork across the student's classes
router.get('/todo', async (req, res) => {
  const user = req.user;
  const allClasses = await myClasses(user);
  // Outstanding work belongs to classes where this user is a student.
  const classes = allClasses.filter(c => !c.archived && !c.userArchived && c.myRole === 'student');
  const classIds = classes.map(c => c._id);
  const [cws, myGroups] = await Promise.all([
    Classwork.find({
      class: { $in: classIds }, trashed: false, state: 'published',
      type: { $nin: ['material', 'announcement'] }, // nothing to hand in for these
    }).sort({ dueAt: 1, createdAt: -1 }).lean(),
    Group.find({ members: user._id }).select('_id').lean(),
  ]);
  const myGroupIds = new Set(myGroups.map(g => String(g._id)));
  const assigned = cws.filter(c => isAssignedTo(c, user._id, myGroupIds));
  const subs = await Submission.find({ student: user._id, classwork: { $in: assigned.map(c => c._id) } }).select('classwork status').lean();
  const finished = new Set(subs.filter(s => ['submitted', 'returned', 'excused', 'complete'].includes(s.status)).map(s => String(s.classwork)));
  const extMap = await extensionDueMap(user._id, assigned.map(c => c._id));
  const titleById = new Map(classes.map(c => [String(c._id), c.title]));
  const items = assigned
    .filter(c => !finished.has(String(c._id)))
    .map(c => ({ ...c, dueAt: effectiveDueFor(c, extMap), className: titleById.get(String(c.class)) || '' }));
  res.json({ items, classes });
});

// GET /api/me/dashboard
router.get('/dashboard', async (req, res) => {
  const user = req.user;
  const role = user.role === 'teacher' || user.role === 'admin' ? 'teacher' : 'student';
  // The home view mirrors Google Classroom: archived classes are put away.
  const [allClasses, unread] = await Promise.all([myClasses(user), unreadCounts(user._id)]);
  const classes = allClasses.filter(c => !c.archived && !c.userArchived);
  const classIds = classes.map(c => c._id);
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 864e5);

  if (role === 'teacher') {
    // Oldest ungraded submissions first: they are the ones students are waiting on.
    const [pending, upcoming, enr] = await Promise.all([
      Submission.find({ class: { $in: classIds }, status: 'submitted' })
        .populate('student', 'name avatarColor')
        .populate('classwork', 'title type pointsPossible')
        .populate('class', 'title')
        .sort({ submittedAt: 1 })
        .limit(60)
        .lean(),
      Classwork.find({ class: { $in: classIds }, trashed: false, state: 'published', dueAt: { $gte: now } })
        .populate('class', 'title')
        .sort({ dueAt: 1 })
        .limit(6)
        .lean(),
      Enrollment.find({ class: { $in: classIds }, role: 'student', status: 'active' }).select('user').lean(),
    ]);

    const toReviewByClass = {};
    for (const s of pending) toReviewByClass[String(s.class && s.class._id)] = (toReviewByClass[String(s.class && s.class._id)] || 0) + 1;

    const studentIds = new Set();
    for (const e of enr) studentIds.add(String(e.user));

    res.json({
      role,
      classes: classes.map(c => ({ ...c, toReview: toReviewByClass[String(c._id)] || 0 })),
      unread,
      stats: {
        classes: classes.length,
        students: studentIds.size,
        toReview: pending.length,
        dueThisWeek: upcoming.filter(u => new Date(u.dueAt) <= weekAhead).length,
      },
      teacher: {
        toReview: pending.slice(0, 8).map(s => ({
          _id: s._id,
          student: s.student ? { _id: s.student._id, name: s.student.name } : null,
          classwork: s.classwork ? { _id: s.classwork._id, title: s.classwork.title, type: s.classwork.type } : null,
          class: s.class ? { _id: s.class._id, title: s.class.title } : null,
          submittedAt: s.submittedAt,
          late: !!s.late,
        })),
        toReviewTotal: pending.length,
        upcoming: upcoming.map(u => ({
          _id: u._id, title: u.title, type: u.type, dueAt: u.dueAt,
          classId: u.class && u.class._id, className: u.class && u.class.title,
          pointsPossible: u.pointsPossible,
        })),
      },
    });
    return;
  }

  // ---- student ----
  const [myGroups, cws] = await Promise.all([
    Group.find({ members: user._id }).select('_id').lean(),
    Classwork.find({ class: { $in: classIds }, trashed: false, state: 'published', type: { $ne: 'material' } })
      .populate('class', 'title color')
      .sort({ dueAt: 1 })
      .lean(),
  ]);
  const myGroupIds = new Set(myGroups.map(g => String(g._id)));
  const assigned = cws.filter(cw => isAssignedTo(cw, user._id, myGroupIds));
  const [subs, extMap] = await Promise.all([
    Submission.find({ student: user._id, classwork: { $in: assigned.map(c => c._id) } })
      .select('classwork status grade.points grade.feedback grade.returnedAt updatedAt')
      .lean(),
    extensionDueMap(user._id, assigned.map(c => c._id)),
  ]);
  const subMap = new Map(subs.map(s => [String(s.classwork), s]));

  const OPEN = new Set(['assigned', 'draft', 'reclaimed']);
  const todo = [];
  const missing = [];
  let earned = 0;
  let possible = 0;
  const recentGrades = [];
  for (const cw of assigned) {
    const s = subMap.get(String(cw._id));
    const status = s ? s.status : 'assigned';
    const dueAt = effectiveDueFor(cw, extMap);
    const overdue = dueAt && new Date(dueAt) < now;
    const open = (!s || OPEN.has(status)) && status !== 'excused';
    if (open) {
      const item = {
        _id: cw._id, title: cw.title, type: cw.type, dueAt, pointsPossible: cw.pointsPossible,
        classId: cw.class && cw.class._id, className: cw.class && cw.class.title, classColor: cw.class && cw.class.color,
        status, overdue: !!overdue,
      };
      todo.push(item);
      if (overdue) missing.push(item);
    }
    if (s && s.grade && s.grade.points !== undefined && cw.pointsPossible > 0) {
      earned += s.grade.points;
      possible += cw.pointsPossible;
      recentGrades.push({
        _id: s._id, title: cw.title, points: s.grade.points, pointsPossible: cw.pointsPossible,
        classId: cw.class && cw.class._id, className: cw.class && cw.class.title, classworkId: cw._id,
        returnedAt: s.grade.returnedAt || s.updatedAt,
        feedback: s.grade.feedback || '',
      });
    }
  }
  todo.sort((a, b) => new Date(a.dueAt || 8.64e15) - new Date(b.dueAt || 8.64e15));
  recentGrades.sort((a, b) => new Date(b.returnedAt || 0) - new Date(a.returnedAt || 0));

  res.json({
    role,
    classes,
    unread,
    stats: {
      classes: classes.length,
      todo: todo.length,
      missing: missing.length,
      averagePercent: possible > 0 ? Math.round((earned / possible) * 1000) / 10 : null,
      dueThisWeek: todo.filter(t => t.dueAt && new Date(t.dueAt) >= now && new Date(t.dueAt) <= weekAhead).length,
    },
    student: {
      todo: todo.slice(0, 10),
      missing: missing.slice(0, 6),
      recentGrades: recentGrades.slice(0, 6),
    },
  });
});

module.exports = router;
