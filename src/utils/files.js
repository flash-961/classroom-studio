'use strict';

const crypto = require('crypto');
const mime = require('mime-types');
const { getBucket } = require('../db');
const { Upload } = require('../models');

// Strip path separators and control chars; never trust a client filename.
function sanitizeFilename(name) {
  const base = String(name || 'file')
    .replace(/[/\\]+/g, '_')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/^\.+/, '')
    .trim();
  return base.slice(0, 255) || 'file';
}

function mimeFor(filename, provided) {
  if (provided && provided !== 'application/octet-stream') return provided;
  return mime.lookup(filename) || 'application/octet-stream';
}

// Store a buffer in GridFS and create Upload metadata. Returns the Upload doc.
async function storeUpload({ buffer, filename, mimeType, uploader, classId = null, context = 'other' }) {
  const bucket = getBucket();
  const clean = sanitizeFilename(filename);
  const type = mimeFor(clean, mimeType);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  const gridFsId = await new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(clean, { contentType: type, metadata: { uploader: String(uploader), context } });
    stream.on('error', reject);
    stream.on('finish', () => resolve(stream.id));
    stream.end(buffer);
  });

  const upload = await Upload.create({
    gridFsId,
    filename: clean,
    mimeType: type,
    size: buffer.length,
    uploader,
    class: classId,
    context,
    sha256,
  });
  return upload;
}

// Open a GridFS download stream for an Upload doc.
function downloadStream(upload) {
  const bucket = getBucket();
  return bucket.openDownloadStream(upload.gridFsId);
}

// Read a GridFS file fully into a Buffer.
function readUploadBuffer(upload) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = downloadStream(upload);
    stream.on('data', c => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

async function deleteUpload(upload) {
  try {
    const bucket = getBucket();
    await bucket.delete(upload.gridFsId);
  } catch { /* ignore */ }
  await Upload.deleteOne({ _id: upload._id });
}

// Content-Disposition header value forcing download with a safe filename (RFC 5987).
function contentDisposition(filename, disposition = 'attachment') {
  // HTTP header values must be ASCII; Unicode names go in the RFC 5987 part only.
  const safe = sanitizeFilename(filename).replace(/["\\]/g, '_').replace(/[^\x20-\x7e]/g, '_');
  const encoded = encodeURIComponent(sanitizeFilename(filename));
  return `${disposition}; filename="${safe}"; filename*=UTF-8''${encoded}`;
}

module.exports = { sanitizeFilename, mimeFor, storeUpload, downloadStream, readUploadBuffer, deleteUpload, contentDisposition };
