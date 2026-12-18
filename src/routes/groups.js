'use strict';

const express = require('express');
const { Group } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { loadClass, requireClassTeacher, requireClassMember } = require('../middleware/classAccess');

const router = express.Router({ mergeParams: true });
router.use(requireAuth, loadClass);

router.get('/', requireClassMember, async (req, res) => {
  const items = await Group.find({ class: req.class._id }).populate('members', 'name email').lean();
  res.json({ items });
});
router.post('/', requireClassTeacher, async (req, res) => {
  const { name, members = [] } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'name required.' });
  const g = await Group.create({ class: req.class._id, name: String(name).trim(), members, createdBy: req.user._id });
  res.status(201).json({ group: g });
});
router.patch('/:groupId', requireClassTeacher, async (req, res) => {
  const g = await Group.findOne({ _id: req.params.groupId, class: req.class._id });
  if (!g) return res.status(404).json({ error: 'Group not found.' });
  if (req.body.name !== undefined) g.name = String(req.body.name).trim();
  if (req.body.members !== undefined) g.members = req.body.members;
  await g.save();
  res.json({ group: g });
});
router.delete('/:groupId', requireClassTeacher, async (req, res) => {
  await Group.deleteOne({ _id: req.params.groupId, class: req.class._id });
  res.json({ ok: true });
});

module.exports = router;
