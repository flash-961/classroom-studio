'use strict';

const express = require('express');
const { Notification } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { emit } = require('../utils/events');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  const { read, limit = '50', page = '1' } = req.query;
  const filter = { user: req.user._id };
  if (read !== undefined) filter.read = read === 'true';
  const skip = (Math.max(1, parseInt(page, 10)) - 1) * parseInt(limit, 10);
  const [items, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(Math.min(200, parseInt(limit, 10))).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ items, total, unread });
});

router.get('/unread-count', async (req, res) => {
  const unread = await Notification.countDocuments({ user: req.user._id, read: false });
  res.json({ unread });
});

router.post('/:id/read', async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
  emit(req.user._id.toString(), { type: 'read', scope: 'notifications' });
  res.json({ ok: true });
});

router.post('/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  emit(req.user._id.toString(), { type: 'read', scope: 'notifications' });
  res.json({ ok: true });
});

router.post('/:id/unread', async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: false });
  emit(req.user._id.toString(), { type: 'read', scope: 'notifications' });
  res.json({ ok: true });
});

// Clear every notification that is already read.
router.delete('/', async (req, res) => {
  const r = await Notification.deleteMany({ user: req.user._id, read: true });
  emit(req.user._id.toString(), { type: 'read', scope: 'notifications' });
  res.json({ ok: true, deleted: r.deletedCount });
});

// Delete a notification
router.delete('/:id', async (req, res) => {
  await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
  emit(req.user._id.toString(), { type: 'read', scope: 'notifications' });
  res.json({ ok: true });
});

module.exports = router;
