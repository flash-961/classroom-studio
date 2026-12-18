'use strict';

const PDFDocument = require('pdfkit');

// Streams a simple, readable PDF table straight to the response.
// columns: [{ label, width? }]  rows: array of arrays
function streamTablePdf(res, { title, subtitle = '', columns, rows, filename = 'export.pdf', landscape = true }) {
  const doc = new PDFDocument({ size: 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 36 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/[^\w.-]+/g, '-')}"`);
  doc.pipe(res);

  const left = doc.page.margins.left;
  const pageWidth = doc.page.width - left - doc.page.margins.right;
  const total = columns.reduce((sum, c) => sum + (c.width || 0), 0);
  const widths = columns.map(c => (c.width ? c.width : Math.max(40, Math.round((pageWidth - total) / columns.filter(x => !x.width).length))));

  function header() {
    doc.font('Helvetica-Bold').fontSize(16).fillColor('#18353d').text(title, left, doc.y);
    if (subtitle) doc.font('Helvetica').fontSize(9).fillColor('#71807d').text(subtitle, left, doc.y + 3);
    doc.moveDown(0.7);
    drawRow(doc, doc.y, columns.map(c => c.label), widths, { bold: true, fill: '#eef4f2' });
    doc.moveDown(0.05);
    doc.y += 18;
  }

  function drawRow(doc, y, cells, widths, { bold = false, fill = null } = {}) {
    const rowWidth = widths.reduce((a, b) => a + b, 0);
    if (fill) doc.rect(left, y - 3, rowWidth, 15).fill(fill);
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).fillColor('#18353d');
    let x = left;
    cells.forEach((cell, i) => {
      doc.text(String(cell == null ? '' : cell), x + 3, y, { width: Math.max(10, widths[i] - 6), lineBreak: false, ellipsis: true });
      x += widths[i];
    });
  }

  header();
  rows.forEach((row, idx) => {
    if (doc.y > doc.page.height - 50) { doc.addPage(); header(); }
    drawRow(doc, doc.y, row, widths, { fill: idx % 2 ? null : '#f7f9f8' });
    doc.y += 15;
  });

  if (rows.length === 0) doc.font('Helvetica').fontSize(10).fillColor('#71807d').text('No records to export.', left, doc.y);
  doc.font('Helvetica').fontSize(7).fillColor('#9aa5a2').text(`Generated ${new Date().toLocaleString()} · Classroom Studio`, left, doc.page.height - 30);
  doc.end();
}

module.exports = { streamTablePdf };
