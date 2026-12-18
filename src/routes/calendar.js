'use strict';

const express = require('express');
const { Classwork, Enrollment, Class } = require('../models');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// GET /api/calendar?from=&to=  -> due-date events across the user's classes.
// Google Classroom's calendar is a read-only snapshot of due dates; we expose the same data via API + can feed ICS.
router.get('/', async (req, res) => {
  const { from, to } = req.query;
  const enr = await Enrollment.find({ user: req.user._id, status: 'active' }).select('class').lean();
  const classIds = enr.map(e => e.class);
  // owned classes
  const owned = await Class.find({ owner: req.user._id }).select('_id').lean();
  const allClassIds = [...new Set([...classIds.map(String), ...owned.map(o => o._id.toString())])];

  const filter = { class: { $in: allClassIds }, trashed: false, state: 'published', dueAt: { $ne: null } };
  if (from || to) { filter.dueAt = {}; if (from) filter.dueAt.$gte = new Date(from); if (to) filter.dueAt.$lte = new Date(to); }

  const items = await Classwork.find(filter).sort({ dueAt: 1 }).lean();
  const classMap = new Map((await Class.find({ _id: { $in: allClassIds } }).select('title').lean()).map(c => [c._id.toString(), c.title]));

  const events = items.map(cw => ({
    id: cw._id,
    title: cw.title,
    type: cw.type,
    classId: cw.class,
    className: classMap.get(cw.class.toString()) || '',
    start: cw.dueAt,
    allDay: false,
    pointsPossible: cw.pointsPossible,
  }));

  res.json({ items: events });
});

module.exports = router;
