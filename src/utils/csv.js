'use strict';

// Minimal RFC-4180 CSV writer.
function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

module.exports = { toCsv, csvCell };
