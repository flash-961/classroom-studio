'use strict';

const express = require('express');
const archiver = require('archiver');
const { Upload, Class, Classwork, Submission, Enrollment, User } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { isTeacherOf, isMember } = require('../middleware/classAccess');
const { downloadStream, readUploadBuffer, contentDisposition, sanitizeFilename, storeUpload } = require('../utils/files');
const { extractText } = require('../utils/fileText');
const { single } = require('../middleware/upload');
const { toCsv } = require('../utils/csv');

const router = express.Router();
router.use(requireAuth);

// ---------- generic upload ----------
// POST /api/files  (multipart field "file"). Optional classId, context.
router.post('/', single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded (field "file").' });
  const { classId, context = 'other' } = req.body || {};
  const upload = await storeUpload({ buffer: req.file.buffer, filename: req.file.originalname, mimeType: req.file.mimetype, uploader: req.user._id, classId: classId || null, context });
  res.status(201).json({ upload });
});

// ---------- individual download (the headline "download files" feature) ----------
async function checkUploadAccess(upload, user) {
  if (upload.uploader.toString() === user._id.toString()) return true;
  if (user.role === 'admin') return true;
  if (upload.class) {
    const klass = await Class.findById(upload.class);
    if (klass && (await isMember(klass, user))) return true;
    if (klass && (await isTeacherOf(klass, user))) return true;
  }
  // submission files: allow class teacher
  const sub = await Submission.findOne({ 'files.upload': upload._id });
  if (sub) { const klass = await Class.findById(sub.class); if (klass && (await isTeacherOf(klass, user))) return true; if (sub.student.toString() === user._id.toString()) return true; }
  // classwork material
  const cw = await Classwork.findOne({ 'materials.upload': upload._id });
  if (cw) { const klass = await Class.findById(cw.class); if (klass && (await isMember(klass, user))) return true; }
  return false;
}

async function serveUpload(req, res, disposition) {
  const upload = await Upload.findById(req.params.uploadId);
  if (!upload) return res.status(404).json({ error: 'File not found.' });
  if (!(await checkUploadAccess(upload, req.user))) return res.status(403).json({ error: 'Not allowed to access this file.' });

  res.setHeader('Content-Type', upload.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', contentDisposition(upload.filename, disposition));
  res.setHeader('Content-Length', String(upload.size || 0));
  res.setHeader('Cache-Control', 'private, max-age=0, no-store');

  const stream = downloadStream(upload);
  stream.on('error', () => { if (!res.headersSent) res.status(500); res.end(); });
  stream.pipe(res);
}

router.get('/:uploadId/download', (req, res, next) => serveUpload(req, res, 'attachment').catch(next));
router.get('/:uploadId/view', (req, res, next) => serveUpload(req, res, 'inline').catch(next));

function svgEscape(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

function thumbSvg(upload, text) {
  const ext = (String(upload.filename || '').split('.').pop() || 'FILE').toUpperCase().slice(0, 6);
  const mime = String(upload.mimeType || '');
  const color = mime === 'application/pdf' || ext === 'PDF' ? '#c95a45'
    : (mime.includes('wordprocessingml') || ext === 'DOC' || ext === 'DOCX') ? '#2f6fb0'
      : (mime.startsWith('image/')) ? '#338f83'
        : (mime.startsWith('text/') || ext === 'TXT' || ext === 'CSV' || ext === 'JSON') ? '#3a8677'
          : '#627784';
  const chunks = (text || '').replace(/\s+/g, ' ').trim().match(/.{1,21}/g) || [];
  const lines = chunks.length
    ? chunks.slice(0, 7).map((l, i) => `<text x="16" y="${48 + i * 17}" font-family="Arial,sans-serif" font-size="8" fill="#4b5e5c">${svgEscape(l)}</text>`).join('')
    : Array.from({ length: 6 }, (_, i) => `<rect x="16" y="${43 + i * 17}" width="${i % 2 ? 94 : 126}" height="6" rx="3" fill="#e4ebe9"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="200" viewBox="0 0 160 200">`
    + `<rect x="5" y="5" width="150" height="190" rx="9" fill="#ffffff" stroke="#dbe4e2"/>`
    + `<path d="M14 5h132a9 9 0 0 1 9 9v15H5v-15a9 9 0 0 1 9-9Z" fill="${color}"/>`
    + `<text x="16" y="24" font-family="Arial,sans-serif" font-size="9" font-weight="700" fill="#ffffff">${svgEscape(ext)}</text>`
    + lines + `</svg>`;
}

// Lightweight preview thumbnail for Google-Classroom-style file cards.
router.get('/:uploadId/thumb', async (req, res, next) => {
  try {
    const upload = await Upload.findById(req.params.uploadId);
    if (!upload) return res.status(404).end();
    if (!(await checkUploadAccess(upload, req.user))) return res.status(403).end();
    res.setHeader('Cache-Control', 'private, max-age=600');
    if (String(upload.mimeType || '').startsWith('image/')) {
      res.setHeader('Content-Type', upload.mimeType);
      return downloadStream(upload).on('error', () => res.end()).pipe(res);
    }
    const buffer = await readUploadBuffer(upload);
    const text = extractText({ originalname: upload.filename, mimetype: upload.mimeType, buffer }, 900);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.send(thumbSvg(upload, text));
  } catch (err) { return next(err); }
});

// Extracted plain text for inline preview of documents that browsers cannot render.
router.get('/:uploadId/text', async (req, res, next) => {
  try {
    const upload = await Upload.findById(req.params.uploadId);
    if (!upload) return res.status(404).json({ error: 'File not found.' });
    if (!(await checkUploadAccess(upload, req.user))) return res.status(403).json({ error: 'Not allowed to access this file.' });
    const buffer = await readUploadBuffer(upload);
    const text = extractText({ originalname: upload.filename, mimetype: upload.mimeType, buffer }, 6000);
    res.json({ text, truncated: text.length >= 6000, filename: upload.filename, mimeType: upload.mimeType });
  } catch (err) { return next(err); }
});

// ---------- ZIP helpers ----------
function zipResponse(res, archive, filename) {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', contentDisposition(filename, 'attachment'));
  archive.pipe(res);
}

async function appendUploadToZip(archive, uploadId, nameInZip) {
  try {
    const upload = await Upload.findById(uploadId);
    if (!upload) return;
    const buffer = await readUploadBuffer(upload);
    archive.append(buffer, { name: sanitizeFilename(nameInZip || upload.filename) });
  } catch { /* skip missing */ }
}

// ---------- NEW FEATURE: bulk "Download all" (Google Classroom cannot zip a whole class) ----------

// All materials of one assignment.
router.get('/classwork/:classworkId/materials.zip', async (req, res, next) => {
  try {
    const cw = await Classwork.findById(req.params.classworkId);
    if (!cw || cw.trashed) return res.status(404).json({ error: 'Classwork not found.' });
    const klass = await Class.findById(cw.class);
    if (!klass || !(await isMember(klass, req.user))) return res.status(403).json({ error: 'Not allowed.' });

    const archive = archiver('zip', { zlib: { level: 9 } });
    zipResponse(res, archive, `${sanitizeFilename(cw.title)}-materials.zip`);
    for (const m of cw.materials) {
      if (m.kind === 'link') { archive.append(`${m.name}\n${m.url}\n`, { name: `${sanitizeFilename(m.name)}.url.txt` }); continue; }
      await appendUploadToZip(archive, m.upload, m.name);
    }
    await archive.finalize();
  } catch (err) { next(err); }
});

// All class materials across the class (teacher + members).
router.get('/classes/:classId/materials.zip', async (req, res, next) => {
  try {
    const klass = await Class.findById(req.params.classId);
    if (!klass || klass.trashed) return res.status(404).json({ error: 'Class not found.' });
    if (!(await isMember(klass, req.user))) return res.status(403).json({ error: 'Not allowed.' });

    const classwork = await Classwork.find({ class: klass._id, trashed: false, state: 'published' }).lean();
    const archive = archiver('zip', { zlib: { level: 9 } });
    zipResponse(res, archive, `${sanitizeFilename(klass.title)}-materials.zip`);
    for (const cw of classwork) {
      const folder = sanitizeFilename(cw.topic || 'General');
      const cwFolder = `${folder}/${sanitizeFilename(cw.title)}`;
      for (const m of (cw.materials || [])) {
        if (m.kind === 'link') { archive.append(`${m.name}\n${m.url}\n`, { name: `${cwFolder}/${sanitizeFilename(m.name)}.url.txt` }); continue; }
        await appendUploadToZip(archive, m.upload, `${cwFolder}/${m.name}`);
      }
    }
    await archive.finalize();
  } catch (err) { next(err); }
});

// All student submissions for an assignment as a zip (teacher). One folder per student.
router.get('/classwork/:classworkId/submissions.zip', async (req, res, next) => {
  try {
    const cw = await Classwork.findById(req.params.classworkId);
    if (!cw || cw.trashed) return res.status(404).json({ error: 'Classwork not found.' });
    const klass = await Class.findById(cw.class);
    if (!klass || !(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });

    const subs = await Submission.find({ classwork: cw._id }).lean();
    const students = await User.find({ _id: { $in: subs.map(s => s.student) } }).select('name').lean();
    const nameById = new Map(students.map(s => [s._id.toString(), s.name]));

    const archive = archiver('zip', { zlib: { level: 9 } });
    zipResponse(res, archive, `${sanitizeFilename(cw.title)}-submissions.zip`);
    for (const sub of subs) {
      const studentFolder = sanitizeFilename(nameById.get(sub.student.toString()) || `student-${sub.student}`);
      if (sub.text) archive.append(sub.text, { name: `${studentFolder}/answer.txt` });
      if (sub.links && sub.links.length) archive.append(sub.links.join('\n'), { name: `${studentFolder}/links.txt` });
      for (const f of (sub.files || [])) await appendUploadToZip(archive, f.upload, `${studentFolder}/${f.name}`);
    }
    await archive.finalize();
  } catch (err) { next(err); }
});

// Full class export zip (teacher): roster, classwork, materials, submissions, gradebook.csv.
router.get('/classes/:classId/export.zip', async (req, res, next) => {
  try {
    const klass = await Class.findById(req.params.classId);
    if (!klass || klass.trashed) return res.status(404).json({ error: 'Class not found.' });
    if (!(await isTeacherOf(klass, req.user))) return res.status(403).json({ error: 'Teacher access required.' });

    const classwork = await Classwork.find({ class: klass._id, trashed: false }).sort({ createdAt: 1 }).lean();
    const enrollments = await Enrollment.find({ class: klass._id, status: 'active' }).populate('user', 'name email').lean();
    const studentIds = enrollments.filter(e => e.role === 'student').map(e => e.user._id.toString());
    const subs = await Submission.find({ class: klass._id }).lean();

    const archive = archiver('zip', { zlib: { level: 9 } });
    zipResponse(res, archive, `${sanitizeFilename(klass.title)}-export.zip`);

    // roster
    archive.append(toCsv(['Name', 'Email', 'ClassRole'], enrollments.map(e => [e.user ? e.user.name : '', e.user ? e.user.email : '', e.role])), { name: 'roster.csv' });

    // gradebook.csv
    const gbHeaders = ['Student', 'Email', ...classwork.filter(c => c.type === 'assignment' || c.type === 'quiz').map(c => `${c.title} (${c.pointsPossible})`), 'Total'];
    const students = enrollments.filter(e => e.role === 'student' && e.user);
    const gradeRows = students.map(st => {
      const cells = [st.user.name, st.user.email];
      let total = 0;
      for (const cw of classwork.filter(c => c.type === 'assignment' || c.type === 'quiz')) {
        const s = subs.find(x => x.classwork.toString() === cw._id.toString() && x.student.toString() === st.user._id.toString());
        const pts = s && s.grade && s.grade.points !== undefined ? s.grade.points : '';
        if (typeof pts === 'number') total += pts;
        cells.push(pts);
      }
      cells.push(total);
      return cells;
    });
    archive.append(toCsv(gbHeaders, gradeRows), { name: 'gradebook.csv' });

    // classwork + materials
    for (const cw of classwork) {
      const folder = `classwork/${sanitizeFilename(cw.topic || 'General')}/${sanitizeFilename(cw.title)}`;
      archive.append(`# ${cw.title}\n\nType: ${cw.type}\nDue: ${cw.dueAt || ''}\nPoints: ${cw.pointsPossible}\n\n${cw.description || ''}`, { name: `${folder}/README.txt` });
      for (const m of (cw.materials || [])) {
        if (m.kind === 'link') { archive.append(`${m.name}\n${m.url}\n`, { name: `${folder}/materials/${sanitizeFilename(m.name)}.url.txt` }); continue; }
        await appendUploadToZip(archive, m.upload, `${folder}/materials/${m.name}`);
      }
      // submissions
      for (const sub of subs.filter(s => s.classwork.toString() === cw._id.toString())) {
        const stName = sanitizeFilename((students.find(st => st.user._id.toString() === sub.student.toString()) || {}).user?.name || `student-${sub.student}`);
        const sFolder = `${folder}/submissions/${stName}`;
        if (sub.text) archive.append(sub.text, { name: `${sFolder}/answer.txt` });
        for (const f of (sub.files || [])) await appendUploadToZip(archive, f.upload, `${sFolder}/${f.name}`);
      }
    }

    await archive.finalize();
  } catch (err) { next(err); }
});

module.exports = router;
