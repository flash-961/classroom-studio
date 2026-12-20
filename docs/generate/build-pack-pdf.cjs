'use strict';
/*
 * Builds the updated submission pack PDF:
 *   docs/Classroom_Studio_Submission_Pack_Updated.pdf
 * Same 7-page structure as the original pack, content corrected against the project.
 * Run: node docs/generate/build-pack-pdf.cjs
 */
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const dir = __dirname;
const out = path.join(dir, '..', 'Classroom_Studio_Submission_Pack_Updated.pdf');

const INK = '#173b3b';
const MUTED = '#6b7c79';
const LINE = '#c9d6d2';
const HEAD = '#eef5f3';
const M = 45;

const doc = new PDFDocument({
  autoFirstPage: false,
  info: { Title: 'Classroom Studio - Submission Pack (Updated)', Author: 'Classroom Studio' },
});
const outStream = fs.createWriteStream(out);
outStream.on('error', (e) => { console.error('write error', e); process.exit(1); });
outStream.on('finish', () => { console.log('PDF written:', out); process.exit(0); });
doc.pipe(outStream);

function newPage(layout = 'portrait') {
  doc.addPage({ size: 'A4', layout, margins: { top: M, bottom: M, left: M, right: M } });
  return doc;
}

function title(t, sub) {
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(18).text(t, M, M);
  if (sub) doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(sub, M, doc.y + 5, { width: doc.page.width - M * 2, lineGap: 1 });
}

function fields() {
  doc.font('Helvetica').fontSize(10).fillColor(MUTED);
  doc.text('Group: __________    Members & Reg #: ________________________________', M, doc.y + 10);
}

// Starts a section 14pt below the current content and draws its heading.
function sectionTitle(t) {
  doc.y += 14;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(12.5).text(t, M, doc.y);
  doc.y += 2;
}

function para(t, opts = {}) {
  doc.font(opts.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(opts.size || 9.5).fillColor(opts.muted ? MUTED : INK);
  doc.text(t, M, doc.y + (opts.gap !== undefined ? opts.gap : 6), { width: doc.page.width - M * 2, lineGap: 1.5 });
}

// Grid table with wrapped cells; returns the y coordinate just below the table.
function table(x, y, widths, header, rows, opts = {}) {
  const size = opts.fontSize || 8.5;
  const pad = opts.pad || 5;
  let cy = y;
  const maxY = doc.page.height - M;
  const drawRow = (cells, isHead) => {
    doc.font(isHead ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
    const heights = cells.map((c, i) => doc.heightOfString(String(c == null ? '' : c), { width: widths[i] - pad * 2 }));
    const rh = Math.max(13, ...heights) + pad * 2;
    if (cy + rh > maxY) { newPage(opts.landscape ? 'landscape' : 'portrait'); cy = M; }
    let cx = x;
    cells.forEach((c, i) => {
      doc.rect(cx, cy, widths[i], rh).fillAndStroke(isHead ? HEAD : '#ffffff', LINE);
      doc.fillColor(INK).font(isHead ? 'Helvetica-Bold' : 'Helvetica').fontSize(size)
        .text(String(c == null ? '' : c), cx + pad, cy + pad, { width: widths[i] - pad * 2, lineGap: 1 });
      cx += widths[i];
    });
    cy += rh;
  };
  if (header) drawRow(header, true);
  rows.forEach((r) => drawRow(r, false));
  return cy;
}

const CONTENT_W = () => doc.page.width - M * 2;

// ===================== PAGE 1: plan =====================
newPage('portrait');
title('Submission Plan - Classroom Studio', 'Sirf sir ke COMMON REQUIREMENTS (1-7) ke mutabiq. Is PDF ke baaki pages isi order mein hain.');
doc.y += 12;
doc.y = table(M, doc.y, [22, 105, 125, 165, CONTENT_W() - 417],
  ['#', 'Item', 'Kis cheez par', 'Hand-drawn?', 'Page / kitne'],
  [
    ['1', 'Use case diagram', 'A4 paper', 'HAAN - zaroori. Tool wali accept nahi. Original sheet class mein dena hai.', '1 A4 sheet (sirf diagram)'],
    ['2', 'Use case descriptions (3)', 'A4 (printed ya likhi hui)', 'Nahi zaroori', '1-2 A4 pages'],
    ['3', 'Class diagram', 'Chart paper (ya A3 print)', 'Haath se ya tool se - dono theek', '1 chart paper'],
    ['4', 'Pattern justification table', 'A4 (printed)', 'Nahi', '1 A4 page'],
    ['5', 'Source code', 'GitHub repo + README', '-', 'Har member ke apne commits'],
    ['6', 'Contribution sheet', 'A4 (printed)', 'Nahi', '1 A4 page'],
    ['7', 'Demo + viva', 'Laptop par live', '-', 'Har member apna hissa khud chalaye'],
  ]);

sectionTitle('A4 sheet 1 - Use case diagram (hand-drawn)');
para('Is sheet par kya hoga: sirf diagram. Description isse alag page par jayegi.');
para('Upar likho: Group project name (Classroom Studio), saare members ke naam aur Reg #.', { muted: true });
para('Diagram mein: system boundary (bada box), actors (Teacher, Student, Admin), 8+ use cases, kam az kam ek \u00abinclude\u00bb aur ek \u00abextend\u00bb.', { muted: true });
para('Kaise banana: pen/pencil, A4 landscape. Page 3 wali diagram dekh kar copy karo. Association solid line se, include/extend dashed arrow se aur arrow base use case ki taraf.', { muted: true });

sectionTitle('A4 pages - Use case descriptions');
para('3 use cases: Submit Assignment, Grade Submission, Join Class. Har ek ke liye ID, name, primary actor, pre-conditions, main flow, alternate/exception flow, post-conditions. Ye diagram sheet par nahi, alag page par jayegi. Chahein to haath se bhi likh sakte ho.');

sectionTitle('Chart paper - Class diagram');
para('Is par sirf class diagram: sab classes boxes mein (naam / attributes / methods), relationships, aur do cheezein jo sir ne khaas maangi hain:');
para('1. Pattern roles: har class ke upar likho (Subject, Observer, ConcreteObserver, Creator, Strategy, ConcreteStrategy, Component, Composite, Leaf). Har pattern ka alag rang use karo.', { muted: true });
para('2. OOP pillars: jahan lagte hain wahan note likho (Encapsulation, Inheritance, Polymorphism, Abstraction).', { muted: true });
para('Layout: upar Users + Observer/Subject, beech mein ClassRoom/Topic/ClassPost aur uske subclasses, neeche Strategy wali classes. Ek kone mein legend (rangon ka matlab). Upar group name aur members.', { muted: true });

// ===================== PAGE 2: index =====================
newPage('portrait');
title('Is PDF ke pages (page 1-2 yeh plan hai)');
doc.y += 12;
doc.y = table(M, doc.y, [60, 220, CONTENT_W() - 280],
  ['PDF page', 'Kya hai', 'Kahan lagana'],
  [
    ['3', 'Use case diagram (copy karne ke liye)', 'A4 par haath se banao'],
    ['4', 'Use case descriptions (3)', 'A4 - print karo ya likho'],
    ['5', 'Class diagram (copy karne ke liye)', 'Chart paper par banao, ya A3 print'],
    ['6', 'Pattern justification table + OOP pillars', 'A4 - print karo'],
    ['7', 'Contribution sheet', 'A4 - print karo'],
  ]);
doc.y += 8;
para('Zaroori: pattern table mein "File / class" column apne asli code ke mutabiq bharo. Jo pattern code mein nahi hai us ke koi marks nahi.', { bold: true });
para('Updated edition: ye copy project code ke mutabiq correct ki gayi hai - jo classes project mein nahi thin wo diagram se hata di gayin, jo code mein hain wo add ki gayin, aur pattern table bhar diya gaya hai.', { muted: true });

// ===================== PAGE 3: use case diagram =====================
newPage('landscape');
doc.image(path.join(dir, 'use-case-diagram.png'), 30, 22, { width: doc.page.width - 60 });

// ===================== PAGE 4: use case descriptions =====================
newPage('portrait');
title('Use Case Descriptions - Classroom Studio');
fields();
doc.y += 8;
const kv = (rows) => table(M, doc.y, [120, CONTENT_W() - 120], null, rows, { fontSize: 8, pad: 4 });
doc.y = kv([['ID', 'UC-01'], ['Name', 'Submit Assignment'], ['Primary actor', 'Student'],
  ['Pre-conditions', 'Student logged in and enrolled; assignment posted, assigned to the student, and accepts submissions.'],
  ['Main flow', '1. Student opens the assignment.\n2. System shows details, due date and status.\n3. Student enters text, a link, and/or selects files (Upload File is optional).\n4. Student presses Turn in and confirms.\n5. System saves the submission with timestamp, status SUBMITTED.\n6. System notifies the teacher (Observer pattern).'],
  ['Alternate / exception flow', '4a. Due date passed and late submissions allowed: system marks status LATE and accepts it.\n4b. Due date passed and late not allowed: error shown, submission refused.\n3a. Student needs more time: Request Extension (an approved extension moves the due date for that student).\n3b. File invalid / too large: error shown, student retries.\n5a. Save fails: message shown, nothing stored.'],
  ['Post-conditions', 'Submission stored; status SUBMITTED or LATE; teacher notified.']]);
doc.y += 8;
doc.y = kv([['ID', 'UC-02'], ['Name', 'Grade Submission'], ['Primary actor', 'Teacher'],
  ['Pre-conditions', 'Teacher logged in and owns the class; at least one submission exists.'],
  ['Main flow', '1. Teacher opens the submissions list of an assignment.\n2. System shows each submission with status.\n3. System applies the class grading scheme (Select Grading Strategy: Points / Percent / Letter / Pass-Fail).\n4. Teacher enters points and feedback.\n5. System applies the late penalty when configured (Apply Late Penalty).\n6. Teacher returns the grade.\n7. System notifies the student (Observer pattern).'],
  ['Alternate / exception flow', '4a. Score above max points: error, re-enter (enforced by Submission.applyGrade).\n5a. Submission missing: grade cannot be applied.\n6a. Teacher saves without returning: grade stays hidden from the student.'],
  ['Post-conditions', 'Grade + feedback stored; status RETURNED; student notified; gradebook updated.']]);
doc.y += 8;
doc.y = kv([['ID', 'UC-03'], ['Name', 'Join Class'], ['Primary actor', 'Student'],
  ['Pre-conditions', 'Student has an account and is logged in; teacher created the class and shared the code.'],
  ['Main flow', '1. Student chooses "Join class".\n2. Student enters the class code.\n3. System validates the code.\n4. System adds the student to the class.\n5. System shows the class stream.'],
  ['Alternate / exception flow', '3a. Invalid code: error, retry.\n3b. Already enrolled: opens the class.\n3c. Class archived: joining refused.'],
  ['Post-conditions', 'Student enrolled and registered to receive notifications.']]);

// ===================== PAGE 5: class diagram =====================
newPage('landscape');
doc.image(path.join(dir, 'class-diagram.png'), 30, 22, { width: doc.page.width - 60 });

// ===================== PAGE 6: pattern table + OOP pillars =====================
newPage('portrait');
title('Pattern Justification Table - Classroom Studio');
fields();
doc.y += 8;
doc.y = table(M, doc.y, [48, 130, 150, CONTENT_W() - 328],
  ['Pattern', 'Problem it solves in our project', 'Participating classes', 'File / class where implemented'],
  [
    ['Observer', 'Students must be notified of new posts, due dates and returned grades; teachers of new submissions, without the class room knowing who they are.', 'Subject, ClassRoomSubject (ConcreteSubject), Observer, StudentObserver and TeacherObserver (ConcreteObservers)', 'src/domain/observer/*.js - dispatched by src/utils/classroomEvents.js from src/routes/classwork.js and src/routes/submissions.js'],
    ['Factory', 'Create Announcement / Assignment / Quiz / Material / Question in one place instead of scattered new calls.', 'PostFactory (Creator), ClassPost (Product), AssignmentPost, QuizPost, MaterialPost, QuestionPost, AnnouncementPost', 'src/domain/classwork/PostFactory.js - used in src/routes/classwork.js. Second factory: AccountFactory in src/domain/accounts/'],
    ['Strategy', 'Each assignment needs its own grading scheme and late policy, swappable without changing Assignment.', 'GradingScheme, PointsScheme, PercentScheme, LetterScheme, PassFailScheme; LatePenaltyPolicy, NoPenalty, FlatPenalty, DailyPenalty', 'src/domain/grading/GradingScheme.js, src/domain/grading/LatePenaltyPolicy.js - used in src/routes/gradebook.js and src/routes/submissions.js'],
    ['Composite', 'countPending() and getTotalMark() must work on a single post or a whole topic the same way.', 'ClassComponent (Component), PostLeaf (Leaf), TopicComposite (Composite), ClassComposite (root), ClassRoom (root wrapper)', 'src/domain/composite/ClassComposite.js, src/domain/classroom/ClassRoom.js - used in src/routes/classwork.js'],
  ], { fontSize: 7.8 });

sectionTitle('OOP Pillars - where applied');
doc.y = table(M, doc.y, [70, 250, CONTENT_W() - 320],
  ['Pillar', 'Where applied in our design', 'File / class'],
  [
    ['Encapsulation', 'Submission grade and feedback are private; only a Teacher can set them through applyGrade(). ClassPost state is private with getters and a validated setter. ClassRoom lists are private.', 'src/domain/submissions/Submission.js; src/domain/classwork/ClassPost.js; src/domain/classroom/ClassRoom.js'],
    ['Inheritance', 'Account -> Student, Teacher, Admin; ClassPost -> Assignment, Quiz, Material, Question, Announcement; ClassComponent -> PostLeaf, TopicComposite -> ClassComposite; GradingScheme -> 4 schemes; LatePenaltyPolicy -> 3 policies.', 'src/domain/accounts/, src/domain/classwork/, src/domain/composite/, src/domain/grading/'],
    ['Polymorphism', 'Each post type overrides acceptsSubmissions() and displayType(); strategies override label() / penaltyPercent(); accounts override getRole() / canTeach() / canAdminister().', 'Same files as above'],
    ['Abstraction', 'Abstract classes Account, ClassPost, GradingScheme, LatePenaltyPolicy, ClassComponent, Subject, Observer.', 'src/domain/**'],
  ], { fontSize: 8.2 });

// ===================== PAGE 7: contribution sheet =====================
newPage('portrait');
title('Contribution Sheet - Classroom Studio');
doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('Group: __________    Date: __________', M, doc.y + 10);
doc.y += 8;
doc.y = table(M, doc.y, [90, 50, 100, 80, 130, CONTENT_W() - 450],
  ['Member name', 'Reg #', 'Module (code)', 'Diagram(s)', 'Part of code / files', 'GitHub username'],
  Array.from({ length: 6 }, () => ['', '', '', '', '', '']), { fontSize: 9 });
doc.y += 10;
para('Misaal: Module = Grading (Strategy classes) - Diagram = Class diagram - Code = src/domain/grading/GradingScheme.js, LatePenaltyPolicy.js. Har member ka apna naam commits mein hona chahiye.', { muted: true });

doc.end();
