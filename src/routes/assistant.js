'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { Class, Classwork, Enrollment, Submission } = require('../models');
const { getSettings } = require('../utils/settings');
const { resolveProvider } = require('../utils/quizGenerate');

const router = express.Router();
router.use(requireAuth);

// Light per-user throttle so the AI quota is not exhausted by rapid clicks.
const LIMIT = 25;
const WINDOW_MS = 5 * 60 * 1000;
const hits = new Map();

function rateLimited(userId) {
  const now = Date.now();
  const rec = hits.get(String(userId)) || { count: 0, resetAt: now + WINDOW_MS };
  if (now >= rec.resetAt) { rec.count = 0; rec.resetAt = now + WINDOW_MS; }
  rec.count += 1;
  hits.set(String(userId), rec);
  return rec.count > LIMIT;
}

// Only include context the signed-in user is already allowed to see.
async function buildContext(user) {
  const cfg = await getSettings();
  const parts = [
    `Workspace: ${cfg.workspaceName || 'Classroom Studio'}`,
    `Signed-in user: ${user.name} (${user.role})`,
  ];
  if (user.role === 'admin') return parts.join('\n');

  const enr = await Enrollment.find({ user: user._id, status: 'active', archived: false }).select('class').lean();
  const owned = user.role !== 'student'
    ? await Class.find({ owner: user._id, trashed: false, archived: false }).select('_id').lean()
    : [];
  const ids = [...new Set([...enr.map(e => String(e.class)), ...owned.map(c => String(c._id))])];
  const classes = ids.length
    ? await Class.find({ _id: { $in: ids }, trashed: false, archived: false }).select('title').lean()
    : [];
  parts.push('Classes: ' + (classes.length ? classes.map(c => c.title).join(', ') : 'none'));

  if (user.role === 'student') {
    const soon = new Date(Date.now() + 7 * 864e5);
    const cws = await Classwork.find({
      class: { $in: ids }, trashed: false, state: 'published',
      type: { $nin: ['material', 'announcement'] }, dueAt: { $lte: soon },
    }).populate('class', 'title').sort({ dueAt: 1 }).limit(8).lean();
    parts.push('Upcoming / recent deadlines: ' + (cws.length
      ? cws.map(c => `${c.title} (${c.class && c.class.title ? c.class.title : 'class'}, due ${new Date(c.dueAt).toLocaleString()})`).join('; ')
      : 'none'));
  } else if (user.role === 'teacher') {
    const pending = await Submission.countDocuments({ class: { $in: ids }, status: 'submitted' });
    parts.push(`Ungraded submissions waiting: ${pending}`);
  }
  return parts.join('\n');
}

// POST /api/assistant/chat  { messages: [{ role: 'user'|'assistant', content }] }
router.post('/chat', async (req, res) => {
  const body = req.body || {};
  const raw = Array.isArray(body.messages)
    ? body.messages
    : (body.message ? [{ role: 'user', content: body.message }] : []);
  const history = raw
    .filter(m => m && ['user', 'assistant'].includes(m.role) && String(m.content || '').trim())
    .slice(-12)
    .map(m => ({ role: m.role, content: String(m.content).trim().slice(0, 3000) }));
  if (!history.length || history[history.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Ask a question first.' });
  }
  if (rateLimited(req.user._id)) {
    return res.status(429).json({ error: 'You are sending messages too quickly. Please wait a few minutes and try again.' });
  }

  let provider;
  try {
    provider = await resolveProvider();
  } catch {
    provider = { key: '' };
  }
  if (!provider.key) {
    return res.status(503).json({ error: 'The AI assistant is not configured yet. Ask an administrator to add an AI API key in Admin > Settings.' });
  }

  let context = '';
  try { context = await buildContext(req.user); } catch { /* general assistant still works */ }
  const system = `You are the Classroom Studio AI assistant: a friendly, helpful tutor and classroom helper.
You can answer general questions like ChatGPT, explain concepts, help students study, and help teachers plan lessons or activities.
You also receive limited context about the signed-in user's workspace. Answer questions about their classes, deadlines, or ungraded work using ONLY that context - never invent grades, due dates, class names, or school policies. If information is not in the context, say you don't have access to it and point them to the relevant page in Classroom Studio.
Be clear, accurate, and concise (usually under 220 words). Use short paragraphs or bullet points when helpful.

Workspace context:
${context}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  let response;
  try {
    response = await fetch(`${provider.base}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provider.key}` },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0.5,
        max_tokens: provider.isGroq ? 700 : 1000,
        messages: [{ role: 'system', content: system }, ...history],
      }),
    });
  } catch {
    return res.status(502).json({ error: 'Could not reach the AI provider. Please try again shortly.' });
  } finally { clearTimeout(timer); }

  const rawBody = await response.text();
  if (!response.ok) {
    let msg = `AI provider error (${response.status})`;
    try { const j = JSON.parse(rawBody); if (j && j.error && j.error.message) msg = j.error.message; } catch {}
    return res.status(502).json({ error: `AI assistant is unavailable right now: ${msg}` });
  }
  try {
    const data = JSON.parse(rawBody);
    const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!reply || !String(reply).trim()) throw new Error('empty reply');
    return res.json({ reply: String(reply).trim(), source: 'ai' });
  } catch {
    return res.status(502).json({ error: 'The AI returned an unexpected response. Please try again.' });
  }
});

module.exports = router;
