'use strict';

const path = require('path');
const zlib = require('zlib');

const TEXT_EXT = new Set([
  '.txt', '.md', '.markdown', '.csv', '.json', '.log', '.js', '.jsx', '.ts', '.tsx',
  '.html', '.htm', '.css', '.xml', '.yaml', '.yml', '.py', '.java', '.cpp', '.c',
  '.sql', '.sh', '.env', '.ini', '.rtf',
]);

// Best-effort text extraction from simple PDFs (including FlateDecode streams).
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

// Best-effort text extraction from DOCX (word/document.xml inside the ZIP).
function extractDocxText(buffer) {
  const needle = Buffer.from('word/document.xml');
  let idx = 0;
  while ((idx = buffer.indexOf(needle, idx)) >= 0) {
    // Local file header: signature(4), version(2), flags(2), method(2), ... compressed size(4), uncompressed size(4), nameLen(2), extraLen(2)
    const header = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), idx);
    if (header >= 0 && header + 30 <= buffer.length) {
      const method = buffer.readUInt16LE(header + 8);
      const compSize = buffer.readUInt32LE(header + 18);
      const nameLen = buffer.readUInt16LE(header + 26);
      const extraLen = buffer.readUInt16LE(header + 28);
      const dataStart = header + 30 + nameLen + extraLen;
      if (dataStart < buffer.length) {
        const raw = compSize > 0 ? buffer.subarray(dataStart, dataStart + compSize) : buffer.subarray(dataStart, idx + needle.length + 200);
        try {
          const xml = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8');
          return xml
            .replace(/<\/w:p>/g, '\n')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
            .replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
        } catch { /* try next occurrence */ }
      }
    }
    idx += needle.length;
  }
  return '';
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
  if (ext === '.docx' || mime.includes('wordprocessingml')) {
    try { return extractDocxText(file.buffer).slice(0, limit); } catch { return ''; }
  }
  return '';
}

module.exports = { extractText, extractPdfText, extractDocxText, TEXT_EXT };
