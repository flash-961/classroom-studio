'use strict';

const express = require('express');
const { SupportTicket, User } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { array } = require('../middleware/upload');
const { storeUpload } = require('../utils/files');
const { notify } = require('../utils/notify');

const router = express.Router();
router.use(requireAuth);

// POST /api/support  { subject, message } -> goes straight to the admins
router.post('/', array('files', 3), async (req, res) => {
  const { subject = '', message = '', category = 'other' } = req.body || {};
  if (!String(subject).trim() || !String(message).trim()) return res.status(400).json({ error: 'subject and message are required.' });
  const cat = ['question', 'bug', 'account', 'class', 'other'].includes(category) ? category : 'other';

  // Optional screenshots / files (up to 3).
  const attachments = [];
  for (const f of (req.files || [])) {
    // eslint-disable-next-line no-await-in-loop
    const upload = await storeUpload({ buffer: f.buffer, filename: f.originalname, mimeType: f.mimetype, uploader: req.user._id, context: 'other' });
    attachments.push({ name: upload.filename, upload: upload._id, mimeType: upload.mimeType, size: upload.size });
  }

  const ticket = await SupportTicket.create({
    user: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role,
    category: cat, attachments,
    subject: String(subject).trim().slice(0, 200),
    message: String(message).trim().slice(0, 5000),
  });

  const admins = await User.find({ role: 'admin', active: true }).select('_id').lean();
  await Promise.all(admins.map(a => notify(a._id, {
    type: 'system',
    title: `Support request from ${req.user.name}`,
    body: ticket.subject,
    link: '/support',
  })));

  res.status(201).json({ ticket });
});

// GET /api/support/mine -> my requests with admin replies
router.get('/mine', async (req, res) => {
  const items = await SupportTicket.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(20).lean();
  res.json({ items });
});

module.exports = router;
