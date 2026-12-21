'use strict';

const express = require('express');
const { Conversation, Message, User, Class } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { array } = require('../middleware/upload');
const { storeUpload } = require('../utils/files');
const { notifyMany } = require('../utils/notify');
const { emit, emitMany } = require('../utils/events');

const router = express.Router();
router.use(requireAuth);

function me(req) { return req.user._id.toString(); }
function participant(c, id) { return c.participants.map(p => p.toString()).includes(id); }

// list my conversations (with per-conversation unread counts)
router.get('/conversations', async (req, res) => {
  // Conversations that were opened but never used disappear after an hour.
  await Conversation.deleteMany({ title: '', lastMessagePreview: '', lastMessageAt: { $lt: new Date(Date.now() - 3600e3) } }).catch(() => {});
  const convs = await Conversation.find({ participants: req.user._id }).sort({ lastMessageAt: -1 }).populate('participants', 'name email avatarColor role avatarUpload').populate('class', 'title').lean();
  const unread = await Message.aggregate([
    { $match: { conversation: { $in: convs.map(c => c._id) }, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id }, deleted: false } },
    { $group: { _id: '$conversation', n: { $sum: 1 } } },
  ]);
  const unreadMap = new Map(unread.map(u => [String(u._id), u.n]));
  const last = await Message.aggregate([
    { $match: { conversation: { $in: convs.map(c => c._id) }, deleted: false } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$conversation', sender: { $first: '$sender' } } },
  ]);
  const lastMap = new Map(last.map(l => [String(l._id), String(l.sender)]));
  res.json({
    items: convs.map(c => ({
      ...c,
      unread: unreadMap.get(String(c._id)) || 0,
      lastSenderId: lastMap.get(String(c._id)) || null,
    })),
  });
});

// create (or find existing 1:1) conversation
router.post('/conversations', async (req, res) => {
  const { participantIds = [], classId = null, title = '' } = req.body || {};
  const others = participantIds.map(String).filter(id => id !== me(req));
  if (others.length === 0) return res.status(400).json({ error: 'At least one other participant is required.' });

  // verify users exist
  const found = await User.find({ _id: { $in: others } }).select('_id').lean();
  if (found.length !== others.length) return res.status(404).json({ error: 'One or more participants not found.' });

  const participants = [...new Set([me(req), ...others])].sort();

  // Direct 1:1 without class/title -> reuse existing conversation.
  if (!classId && !title && others.length === 1) {
    const existing = await Conversation.findOne({ participants: { $all: participants, $size: participants.length }, class: null, title: '' });
    if (existing) return res.json({ conversation: existing });
  }

  const conv = await Conversation.create({ participants, class: classId || null, title: String(title), lastMessageAt: new Date() });
  res.status(201).json({ conversation: conv });
});

router.get('/conversations/:id', async (req, res) => {
  const conv = await Conversation.findById(req.params.id).populate('participants', 'name email avatarColor').lean();
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!participant(conv, me(req))) return res.status(403).json({ error: 'Not a participant.' });
  res.json({ conversation: conv });
});

// Rename a conversation (group chats / subject line).
router.patch('/conversations/:id', async (req, res) => {
  const conv = await Conversation.findById(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!participant(conv, me(req))) return res.status(403).json({ error: 'Not a participant.' });
  if (req.body.title !== undefined) conv.title = String(req.body.title).slice(0, 160);
  await conv.save();
  res.json({ conversation: conv });
});

// Ephemeral typing indicator, pushed over SSE (nothing is stored).
router.post('/conversations/:id/typing', async (req, res) => {
  const conv = await Conversation.findById(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!participant(conv, me(req))) return res.status(403).json({ error: 'Not a participant.' });
  emitMany(conv.participants.map(String).filter(id => id !== me(req)), {
    type: 'typing', conversationId: conv._id.toString(), userId: me(req), name: req.user.name,
  });
  res.json({ ok: true });
});

router.get('/conversations/:id/messages', async (req, res) => {
  const conv = await Conversation.findById(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!participant(conv, me(req))) return res.status(403).json({ error: 'Not a participant.' });
  const { limit = '100', before } = req.query;
  const filter = { conversation: conv._id };
  if (before) filter.createdAt = { $lt: new Date(before) };
  const items = await Message.find(filter).sort({ createdAt: 1 }).limit(Math.min(500, parseInt(limit, 10))).populate('sender', 'name email avatarColor avatarUpload').lean();
  res.json({ items });
});

// post a message (multipart optional attachments field "files")
router.post('/conversations/:id/messages', array('files', 10), async (req, res) => {
  const conv = await Conversation.findById(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!participant(conv, me(req))) return res.status(403).json({ error: 'Not a participant.' });

  const body = (req.body && req.body.body) ? String(req.body.body).slice(0, 10000) : '';
  const attachments = [];
  for (const f of (req.files || [])) {
    const upload = await storeUpload({ buffer: f.buffer, filename: f.originalname, mimeType: f.mimetype, uploader: req.user._id, classId: conv.class || null, context: 'message' });
    attachments.push({ upload: upload._id, name: upload.filename, mimeType: upload.mimeType, size: upload.size });
  }
  if (!body && attachments.length === 0) return res.status(400).json({ error: 'Message body or attachment required.' });

  const msg = await Message.create({ conversation: conv._id, sender: req.user._id, body, attachments, readBy: [req.user._id] });
  conv.lastMessageAt = new Date();
  conv.lastMessagePreview = body.slice(0, 140) || (attachments.length ? `[${attachments.length} attachment(s)]` : '');
  await conv.save();

  const others = conv.participants.map(p => p.toString()).filter(id => id !== me(req));
  await notifyMany(others, { type: 'message', title: `New message from ${req.user.name}`, body: conv.lastMessagePreview, link: `/messages/${conv._id}`, classId: conv.class });
  // Instant badge + inbox refresh for the other participants (notify() above
  // already pushes the notification record; this carries the conversation id).
  emitMany(others, { type: 'message', conversationId: conv._id.toString(), from: req.user.name, preview: conv.lastMessagePreview });

  const populated = await Message.findById(msg._id).populate('sender', 'name email avatarColor avatarUpload').lean();
  res.status(201).json({ message: populated });
});

// edit own message (Google Classroom private comments cannot be edited)
router.patch('/messages/:id', async (req, res) => {
  const msg = await Message.findById(req.params.id);
  if (!msg || msg.deleted) return res.status(404).json({ error: 'Message not found.' });
  if (msg.sender.toString() !== me(req)) return res.status(403).json({ error: 'Can only edit your own messages.' });
  if (req.body.body !== undefined) msg.body = String(req.body.body).slice(0, 10000);
  msg.editedAt = new Date();
  await msg.save();
  res.json({ message: msg });
});

// soft delete own message
router.delete('/messages/:id', async (req, res) => {
  const msg = await Message.findById(req.params.id);
  if (!msg || msg.deleted) return res.status(404).json({ error: 'Message not found.' });
  if (msg.sender.toString() !== me(req)) return res.status(403).json({ error: 'Can only delete your own messages.' });
  msg.deleted = true; msg.body = '';
  await msg.save();
  // Keep the conversation list preview in sync after a delete.
  const last = await Message.findOne({ conversation: msg.conversation, deleted: false }).sort({ createdAt: -1 });
  const conv = await Conversation.findById(msg.conversation);
  if (conv) {
    conv.lastMessagePreview = last ? (last.body.slice(0, 140) || (last.attachments.length ? `[${last.attachments.length} attachment(s)]` : '')) : '';
    if (last) conv.lastMessageAt = last.createdAt;
    await conv.save();
  }
  res.json({ ok: true });
});

// mark conversation read
router.post('/conversations/:id/read', async (req, res) => {
  const conv = await Conversation.findById(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (!participant(conv, me(req))) return res.status(403).json({ error: 'Not a participant.' });
  await Message.updateMany({ conversation: conv._id, readBy: { $ne: req.user._id } }, { $addToSet: { readBy: req.user._id } });
  emit(me(req), { type: 'read', scope: 'messages', conversationId: conv._id.toString() });
  res.json({ ok: true });
});

// unread count across conversations
router.get('/unread-count', async (req, res) => {
  const convs = await Conversation.find({ participants: req.user._id }).select('_id').lean();
  const ids = convs.map(c => c._id);
  const count = await Message.countDocuments({ conversation: { $in: ids }, readBy: { $ne: req.user._id }, sender: { $ne: req.user._id }, deleted: false });
  res.json({ unread: count });
});

module.exports = router;
