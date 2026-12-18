'use strict';

const { Class, Enrollment } = require('../models');

// Load class into req.class; 404 if missing/trashed.
async function loadClass(req, res, next) {
  try {
    const id = req.params.classId || req.params.id;
    const klass = await Class.findById(id);
    if (!klass || klass.trashed) return res.status(404).json({ error: 'Class not found.' });
    req.class = klass;
    return next();
  } catch (err) {
    return next(err);
  }
}

function isOwner(klass, user) {
  return klass.owner.toString() === user._id.toString();
}

async function getEnrollment(klass, user) {
  return Enrollment.findOne({ class: klass._id, user: user._id, status: 'active' });
}

async function isTeacherOf(klass, user) {
  if (user.role === 'admin') return true;
  if (isOwner(klass, user)) return true;
  const e = await getEnrollment(klass, user);
  return !!e && e.role === 'teacher';
}

async function isMember(klass, user) {
  if (user.role === 'admin') return true;
  if (isOwner(klass, user)) return true;
  const e = await getEnrollment(klass, user);
  return !!e;
}

// Require the requester be a teacher/owner/admin of req.class.
async function requireClassTeacher(req, res, next) {
  try {
    if (!(await isTeacherOf(req.class, req.user))) return res.status(403).json({ error: 'Teacher access required.' });
    return next();
  } catch (err) {
    return next(err);
  }
}

// Require the requester be any active member of req.class.
async function requireClassMember(req, res, next) {
  try {
    if (!(await isMember(req.class, req.user))) return res.status(403).json({ error: 'Class membership required.' });
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { loadClass, requireClassTeacher, requireClassMember, isTeacherOf, isMember, isOwner, getEnrollment };
