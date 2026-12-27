'use strict';

const express = require('express');
const path = require('path');
const zlib = require('zlib');
const { requireAuth } = require('../middleware/auth');
const { array } = require('../middleware/upload');
const { storeUpload, deleteUpload, readUploadBuffer } = require('../utils/files');
const { getSettings } = require('../utils/settings');
const { resolveProvider } = require('../utils/quizGenerate');
const {
  Class, Classwork, Enrollment, Submission, Group, ExtensionRequest,
  AssistantThread, AssistantMessage, SupportTicket, User, Upload,
} = require('../models');

const router = express.Router();
router.use(requireAuth);

// Light per-user throttle so the AI quota is not exhausted by rapid clicks.
const LIMIT = 12;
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

// A student's started-but-not-submitted quiz attempt blocks AI assistance.
async function activeQuizFor(userId) {
  const sub = await Submission.findOne({
    student: userId,
    quizStartedAt: { $exists: true, $ne: null },
    status: { $in: ['assigned', 'draft', 'reclaimed'] },
    'grade.points': { $exists: false },
  }).populate('classwork', 'title class dueAt closeSubmissionsAt').lean();
  if (!sub || !sub.classwork) return null;
  const cw = sub.classwork;
  const now = new Date();
  const effectiveDue = await ExtensionRequest.effectiveDueAt(cw._id, userId, cw.dueAt);
  // If the deadline (or close window) has passed, the attempt can no longer be
  // submitted, so it should not block the assistant forever.
  if (effectiveDue && now > new Date(effectiveDue)) return null;
  if (cw.closeSubmissionsAt && now > new Date(cw.closeSubmissionsAt)) return null;
  return {
    classworkId: String(cw._id),
    classId: cw.class ? String(cw.class) : null,
    title: cw.title || 'your quiz',
  };
}

// GET /api/assistant/quiz-status -> tells the client if a student has an active quiz.
router.get('/quiz-status', async (req, res) => {
  const activeQuiz = req.user.role === 'student' ? await activeQuizFor(req.user._id) : null;
  res.json({ activeQuiz });
});

// Only include context the signed-in user is already allowed to see.
async function buildContext(user) {
  const cfg = await getSettings();
  const parts = [
    `Workspace: ${cfg.workspaceName || 'Classroom Studio'}`,
    `Signed-in user: ${user.name} (${user.role})`,
  ];

  if (user.role === 'admin') {
    const [users, classes, openTickets] = await Promise.all([
      User.countDocuments({}),
      Class.countDocuments({ trashed: false }),
      SupportTicket.countDocuments({ status: 'open' }),
    ]);
    parts.push(`Dashboard: ${users} users, ${classes} classes, ${openTickets} open support requests.`);
    return parts.join('\n');
  }

  const enr = await Enrollment.find({ user: user._id, status: 'active', archived: false }).select('class').lean();
  const owned = user.role !== 'student'
    ? await Class.find({ owner: user._id, trashed: false, archived: false }).select('_id').lean()
    : [];
  const ids = [...new Set([...enr.map(e => String(e.class)), ...owned.map(c => String(c._id))])];
  const classes = ids.length
    ? await Class.find({ _id: { $in: ids }, trashed: false, archived: false }).select('title').lean()
    : [];
  parts.push('Your classes: ' + (classes.length ? classes.map(c => c.title).join(', ') : 'none'));

  if (user.role === 'student') {
    const myGroups = await Group.find({ members: user._id }).select('_id').lean();
    const groupIds = new Set(myGroups.map(g => String(g._id)));
    const cws = await Classwork.find({
      class: { $in: ids }, trashed: false, state: 'published',
      type: { $nin: ['material', 'announcement'] },
    }).populate('class', 'title').sort({ dueAt: 1 }).limit(100).lean();
    const assigned = cws.filter(c => {
      const direct = !c.assignedTo || c.assignedTo.length === 0;
      const group = !c.assignedGroups || c.assignedGroups.length === 0;
      if (direct && group) return true;
      if (!direct && c.assignedTo.some(id => String(id) === String(user._id))) return true;
      if (!group && c.assignedGroups.some(id => groupIds.has(String(id)))) return true;
      return false;
    });
    const cwIds = assigned.map(c => c._id);
    const [subs, exts] = await Promise.all([
      Submission.find({ student: user._id, classwork: { $in: cwIds } }).select('classwork status grade').lean(),
      ExtensionRequest.find({ student: user._id, classwork: { $in: cwIds }, status: 'approved' }).select('classwork extendedDueAt').lean(),
    ]);
    const subMap = new Map(subs.map(s => [String(s.classwork), s]));
    const extMap = new Map();
    for (const e of exts) {
      if (!e.extendedDueAt) continue;
      const k = String(e.classwork);
      const prev = extMap.get(k);
      if (!prev || new Date(e.extendedDueAt) > new Date(prev)) extMap.set(k, e.extendedDueAt);
    }
    const effectiveDue = c => {
      const ext = extMap.get(String(c._id));
      if (!ext) return c.dueAt || null;
      return !c.dueAt || new Date(ext) > new Date(c.dueAt) ? ext : c.dueAt;
    };
    const now = new Date();
    const weekAhead = new Date(now.getTime() + 7 * 864e5);
    const OPEN = new Set(['assigned', 'draft', 'reclaimed']);
    let todo = 0, missing = 0, dueThisWeek = 0, earned = 0, possible = 0;
    const upcoming = [], missingList = [];
    for (const c of assigned) {
      const s = subMap.get(String(c._id));
      const due = effectiveDue(c);
      if ((!s || OPEN.has(s.status)) && (!s || s.status !== 'excused')) {
        todo += 1;
        if (due && new Date(due) < now) {
          missing += 1;
          if (missingList.length < 5) missingList.push(`${c.title}${c.class && c.class.title ? ' (' + c.class.title + ')' : ''}`);
        } else if (due && new Date(due) <= weekAhead) {
          dueThisWeek += 1;
          if (upcoming.length < 5) upcoming.push(`${c.title} due ${new Date(due).toLocaleString()}`);
        }
      }
      if (s && s.grade && typeof s.grade.points === 'number' && c.pointsPossible > 0) {
        earned += s.grade.points;
        possible += c.pointsPossible;
      }
    }
    parts.push(`Dashboard: ${todo} to-do, ${missing} missing, ${dueThisWeek} due this week, average ${possible ? Math.round((earned / possible) * 1000) / 10 + '%' : 'no graded work yet'}.`);
    parts.push('Upcoming deadlines: ' + (upcoming.length ? upcoming.join('; ') : 'none'));
    parts.push('Missing work: ' + (missingList.length ? missingList.join('; ') : 'none'));
  } else if (user.role === 'teacher') {
    const [pending, students, upcoming] = await Promise.all([
      Submission.countDocuments({ class: { $in: ids }, status: 'submitted' }),
      Enrollment.countDocuments({ class: { $in: ids }, role: 'student', status: 'active' }),
      Classwork.find({ class: { $in: ids }, trashed: false, state: 'published', dueAt: { $gte: new Date() } })
        .populate('class', 'title').sort({ dueAt: 1 }).limit(5).lean(),
    ]);
    parts.push(`Dashboard: ${classes.length} active classes, ${students} students, ${pending} submissions to review, ${upcoming.length} upcoming assignments.`);
    parts.push('Upcoming deadlines: ' + (upcoming.length
      ? upcoming.map(c => `${c.title} (${c.class && c.class.title ? c.class.title : 'class'}, due ${new Date(c.dueAt).toLocaleString()})`).join('; ')
      : 'none'));
  }
  return parts.join('\n');
}

const TEXT_EXT = new Set([
  '.txt', '.md', '.markdown', '.csv', '.json', '.log', '.js', '.jsx', '.ts', '.tsx',
  '.html', '.htm', '.css', '.xml', '.yaml', '.yml', '.py', '.java', '.cpp', '.c',
  '.sql', '.sh', '.env', '.ini', '.rtf',
]);

// Best-effort text extraction from simple PDFs (including compressed FlateDecode streams).
function extractPdfText(buffer) {
  const chunks = [];
  const plain = buffer.toString('latin1');
  let idx = 0;
  while ((idx = plain.indexOf('stream', idx)) >= 0) {
    let start = idx + 6;
    if (plain[start] === '\r' && plain[start + 1] === '\n') start += 2;
    else if (plain[start] === '\n') start += 1;
    const end = plain.indexOf('endstream', start);
    if (end < 0) break;
    const raw = buffer.subarray(start, end);
    try {
      const dec = zlib.inflateSync(raw).toString('latin1');
      if (dec.includes('Tj') || dec.includes('TJ')) chunks.push(dec);
    } catch { /* not compressed or not text */ }
    idx = end + 9;
  }
  if (plain.includes('Tj') || plain.includes('TJ')) chunks.push(plain);
  const out = [];
  for (const chunk of chunks) {
    const re = /\((?:\\.|[^\\()])*\)\s*Tj|\[(?:\\.|[^\\\[\]])*\]\s*TJ/g;
    let m;
    while ((m = re.exec(chunk))) {
      const parts = m[0].match(/\((?:\\.|[^\\()])*\)/g) || [];
      out.push(parts.map(p => p.slice(1, -1).replace(/\\([()\\])/g, '$1').replace(/\\n/g, ' ')).join(''));
    }
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

function extractText(file, limit = 12000) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '');
  if (mime.startsWith('text/') || TEXT_EXT.has(ext) || ['application/json', 'application/xml', 'application/javascript'].includes(mime)) {
    return String(file.buffer.toString('utf8')).replace(/\x00/g, '').replace(/\s+/g, ' ').trim().slice(0, limit);
  }
  if (ext === '.pdf' || mime === 'application/pdf') {
    try { return extractPdfText(file.buffer).slice(0, limit); } catch { return ''; }
  }
  return '';
}

// Never expose raw provider errors (org IDs, billing links, token limits) to users.
function friendlyProviderError(status, rawBody) {
  let raw = '';
  try { const j = JSON.parse(rawBody); raw = (j && j.error && j.error.message) || ''; } catch {}
  console.warn('[assistant] AI provider error', status, raw.slice(0, 300));
  if (status === 429 || /rate limit|tokens per minute|too large|please try again in/i.test(raw)) {
    const m = raw.match(/try again in\s+([\d.]+)\s*s/i);
    const secs = m ? Math.max(2, Math.ceil(Number(m[1]))) : 0;
    return {
      status: 429,
      error: secs
        ? `The AI assistant is momentarily busy. Please wait about ${secs} seconds and try again.`
        : 'The AI assistant is momentarily busy. Please wait a few seconds and try again.',
    };
  }
  if (status === 401 || status === 403) {
    return { status: 502, error: 'AI assistant authentication failed. Ask an administrator to check the API key in Admin > Settings.' };
  }
  if (status === 400) {
    return { status: 502, error: 'The AI could not process that request. Try a shorter message or smaller file.' };
  }
  return { status: 502, error: 'The AI assistant is temporarily unavailable. Please try again shortly.' };
}

function parseMessages(raw) {
  let arr = raw;
  if (typeof raw === 'string') { try { arr = JSON.parse(raw); } catch { arr = []; } }
  if (!Array.isArray(arr)) return [];
  return arr
    .filter(m => m && ['user', 'assistant'].includes(m.role) && String(m.content || '').trim())
    .slice(-12)
    .map(m => ({ role: m.role, content: String(m.content).trim().slice(0, 3000) }));
}

async function cleanupThreadUploads(threadId, userId) {
  const msgs = await AssistantMessage.find({ thread: threadId, user: userId }).select('attachments').lean();
  for (const m of msgs) {
    for (const a of m.attachments || []) {
      try { await deleteUpload(a.upload); } catch { /* ignore */ }
    }
  }
}

// GET /api/assistant/threads  -> saved chat sessions for this user only
router.get('/threads', async (req, res) => {
  const threads = await AssistantThread.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(50).lean();
  if (!threads.length) return res.json({ items: [] });
  const stats = await AssistantMessage.aggregate([
    { $match: { user: req.user._id, thread: { $in: threads.map(t => t._id) } } },
    { $sort: { createdAt: 1 } },
    { $group: { _id: '$thread', count: { $sum: 1 }, preview: { $first: '$content' } } },
  ]);
  const byId = new Map(stats.map(s => [String(s._id), s]));
  res.json({ items: threads.map(t => {
    const s = byId.get(String(t._id)) || { count: 0, preview: '' };
    return { _id: t._id, title: t.title || 'New chat', updatedAt: t.updatedAt, messageCount: s.count, preview: String(s.preview || '').slice(0, 120) };
  }) });
});

// GET /api/assistant/threads/:threadId/messages
router.get('/threads/:threadId/messages', async (req, res) => {
  const thread = await AssistantThread.findOne({ _id: req.params.threadId, user: req.user._id }).lean();
  if (!thread) return res.status(404).json({ error: 'Chat not found.' });
  const items = await AssistantMessage.find({ thread: thread._id, user: req.user._id }).sort({ createdAt: 1 }).limit(200).lean();
  res.json({ thread, items });
});

// DELETE /api/assistant/threads/:threadId
router.delete('/threads/:threadId', async (req, res) => {
  const thread = await AssistantThread.findOne({ _id: req.params.threadId, user: req.user._id });
  if (!thread) return res.status(404).json({ error: 'Chat not found.' });
  await cleanupThreadUploads(thread._id, req.user._id);
  await AssistantMessage.deleteMany({ thread: thread._id, user: req.user._id });
  await thread.deleteOne();
  res.json({ deleted: true });
});

// DELETE /api/assistant/history  -> clear all of this user's chats
router.delete('/history', async (req, res) => {
  const threads = await AssistantThread.find({ user: req.user._id }).select('_id').lean();
  for (const t of threads) await cleanupThreadUploads(t._id, req.user._id);
  await AssistantMessage.deleteMany({ user: req.user._id });
  await AssistantThread.deleteMany({ user: req.user._id });
  res.json({ deleted: threads.length });
});

// POST /api/assistant/chat  (JSON or multipart with `files`)
function parseList(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } }
  return [];
}

// Yield text deltas from an OpenAI-compatible SSE stream.
async function* streamDeltas(response) {
  if (!response.body || !response.body.getReader) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      // eslint-disable-next-line no-await-in-loop
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') return;
        try {
          const j = JSON.parse(payload);
          const delta = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
          if (delta) yield String(delta);
        } catch { /* ignore keepalive / partial frames */ }
      }
    }
  } finally { try { reader.releaseLock(); } catch {} }
}

// POST /api/assistant/chat  (JSON or multipart with `files` / `attachmentIds`; `stream=1` for SSE)
router.post('/chat', array('files', 3), async (req, res) => {
  const body = req.body || {};
  const history = parseMessages(body.messages);
  const prompt = String(body.message || (history.length && history[history.length - 1].role === 'user' ? history[history.length - 1].content : '') || '').trim();
  const files = req.files || [];
  const attachmentIds = parseList(body.attachmentIds).slice(0, 3).map(String);
  if (!prompt && !files.length && !attachmentIds.length) return res.status(400).json({ error: 'Ask a question or attach a file first.' });

  // Students with an in-progress quiz cannot use the assistant.
  if (req.user.role === 'student') {
    const activeQuiz = await activeQuizFor(req.user._id);
    if (activeQuiz) {
      return res.status(403).json({
        error: 'AI assistant is disabled while a quiz is in progress. Finish and submit your quiz first, then you can chat with the assistant.',
        activeQuiz,
      });
    }
  }
  if (rateLimited(req.user._id)) {
    return res.status(429).json({ error: 'You are sending messages too quickly. Please wait a few minutes and try again.' });
  }

  let provider;
  try { provider = await resolveProvider(); } catch { provider = { key: '' }; }
  if (!provider.key) {
    return res.status(503).json({ error: 'The AI assistant is not configured yet. Ask an administrator to add an AI API key in Admin > Settings.' });
  }

  const attachments = [];
  const fileBlocks = [];
  const fileLimit = provider.isGroq ? 3000 : 12000;
  function addFileBlock(name, text, hint) {
    if (text) fileBlocks.push(`Attached file "${name}":\n${text}`);
    else if (/\.pdf$/i.test(name)) fileBlocks.push(`Attached file "${name}" (PDF): no selectable text could be extracted. Tell the user to upload a text export for detailed analysis.`);
    else fileBlocks.push(`Attached file "${name}": this is a binary/image file and you can read text content only. Tell the user politely and suggest uploading a text-based file (.txt, .md, .csv, .json, .pdf with selectable text). ${hint || ''}`.trim());
  }
  for (const f of files) {
    if (!f || !f.buffer || !f.buffer.length) continue;
    // eslint-disable-next-line no-await-in-loop
    const upload = await storeUpload({
      buffer: f.buffer, filename: f.originalname, mimeType: f.mimetype,
      uploader: req.user._id, context: 'assistant',
    });
    const text = extractText(f, fileLimit);
    attachments.push({ upload: upload._id, filename: upload.filename, mimeType: upload.mimeType, size: upload.size, textChars: text.length });
    addFileBlock(upload.filename, text);
  }
  for (const id of attachmentIds) {
    // eslint-disable-next-line no-await-in-loop
    const up = await Upload.findOne({ _id: id, uploader: req.user._id }).lean();
    if (!up) continue;
    // eslint-disable-next-line no-await-in-loop
    const buffer = await readUploadBuffer(up);
    const text = extractText({ originalname: up.filename, mimetype: up.mimeType, buffer }, fileLimit);
    attachments.push({ upload: up._id, filename: up.filename, mimeType: up.mimeType, size: up.size, textChars: text.length });
    addFileBlock(up.filename, text);
  }

  let thread = null;
  if (body.threadId) thread = await AssistantThread.findOne({ _id: body.threadId, user: req.user._id });
  if (!thread) {
    thread = await AssistantThread.create({
      user: req.user._id,
      title: (prompt || (attachments[0] && attachments[0].filename) || 'New chat').slice(0, 140),
    });
  }

  const stored = await AssistantMessage.find({ thread: thread._id, user: req.user._id }).sort({ createdAt: 1 }).limit(12).lean();
  const aiMessages = history.length
    ? history.map(m => ({ ...m }))
    : stored.map(m => ({ role: m.role, content: m.content }));
  if (!aiMessages.length || aiMessages[aiMessages.length - 1].role !== 'user') {
    aiMessages.push({ role: 'user', content: prompt || 'Please review the attached file(s).' });
  }
  if (fileBlocks.length) {
    const last = aiMessages[aiMessages.length - 1];
    last.content = (last.content ? last.content + '\n\n' : '') + fileBlocks.join('\n\n');
  }

  const userMessage = await AssistantMessage.create({
    user: req.user._id, thread: thread._id, role: 'user',
    content: prompt || `Review attached file${attachments.length > 1 ? 's' : ''}`,
    attachments,
  });

  let context = '';
  try { context = await buildContext(req.user); } catch { /* general assistant still works */ }
  const system = `You are Classroom Studio AI, a capable, helpful, general-purpose AI assistant.
Answer any topic the user asks about - explain concepts step by step, solve problems, write and edit text, help with coding, study plans, lesson planning, and more. Match the depth and format the user asks for; do not artificially cap your answers. Use Markdown (## headings, **bold**, bullet or numbered lists, tables, fenced code blocks) whenever it makes the answer clearer.
You also receive limited context about the signed-in user's own workspace. Answer questions about their dashboard, classes, deadlines, missing work, or ungraded submissions using ONLY that context - never invent grades, due dates, class names, or school policies. If information is not in the context, say you don't have access to it and point them to the relevant page in Classroom Studio.
When the user attaches a file, its extracted text is included in their message. Answer specifically about that file, quote short relevant parts when useful, and mention the filename. If no text could be read from the file, say so honestly.

Workspace context:
${provider.isGroq ? context.slice(0, 1000) : context}`;

  const wantStream = String(body.stream || '') === '1';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  const convoMessages = provider.isGroq ? aiMessages.slice(-4) : aiMessages;
  const aiPayload = JSON.stringify({
    model: provider.model,
    temperature: 0.5,
    max_tokens: provider.isGroq ? 420 : 2500,
    stream: wantStream,
    messages: [{ role: 'system', content: provider.isGroq ? system.slice(0, 1700) : system }, ...convoMessages],
  });
  let response;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // eslint-disable-next-line no-await-in-loop
      response = await fetch(`${provider.base}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provider.key}` },
        body: aiPayload,
      });
    } catch {
      clearTimeout(timer);
      return res.status(502).json({ error: 'Could not reach the AI provider. Please try again shortly.', threadId: thread._id });
    }
    if (response.ok) break;
    // eslint-disable-next-line no-await-in-loop
    const rawBody = await response.text();
    const friendly = friendlyProviderError(response.status, rawBody);
    if (friendly.status === 429 && attempt === 0) {
      const m = rawBody.match(/try again in\s+([\d.]+)\s*s/i);
      const wait = Math.min(Math.max(m ? Math.ceil(Number(m[1])) : 3, 3), 15);
      try {
        // eslint-disable-next-line no-await-in-loop
        await new Promise(r => setTimeout(r, wait * 1000));
      } catch { /* client aborted */ }
      continue;
    }
    clearTimeout(timer);
    return res.status(friendly.status).json({ error: friendly.error, threadId: thread._id });
  }

  if (wantStream && String(response.headers.get('content-type') || '').includes('text/event-stream')) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify({ threadId: thread._id, userMessage, attachments })}\n\n`);
    let reply = '';
    try {
      for await (const delta of streamDeltas(response)) {
        reply += delta;
        if (!res.writableEnded) res.write(`data: ${JSON.stringify({ delta })}\n\n`);
      }
    } catch { /* client stopped or provider dropped the stream */ }
    clearTimeout(timer);
    if (reply.trim()) {
      const assistantMessage = await AssistantMessage.create({
        user: req.user._id, thread: thread._id, role: 'assistant', content: reply.trim(),
      });
      thread.updatedAt = new Date();
      await thread.save();
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ done: true, reply: reply.trim(), assistantMessage })}\n\n`);
        res.end();
      }
    } else if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: 'The AI returned no response. Please try again.' })}\n\n`);
      res.end();
    }
    return;
  }

  clearTimeout(timer);
  const rawBody = await response.text();
  let reply = '';
  try {
    const data = JSON.parse(rawBody);
    reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!reply || !String(reply).trim()) throw new Error('empty reply');
    reply = String(reply).trim();
  } catch {
    return res.status(502).json({ error: 'The AI returned an unexpected response. Please try again.', threadId: thread._id });
  }

  const assistantMessage = await AssistantMessage.create({
    user: req.user._id, thread: thread._id, role: 'assistant', content: reply,
  });
  thread.updatedAt = new Date();
  await thread.save();

  res.json({
    reply, source: 'ai', threadId: thread._id,
    userMessage, assistantMessage, attachments,
  });
});

module.exports = router;
