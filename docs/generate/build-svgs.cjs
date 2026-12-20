'use strict';
/*
 * Builds the two diagrams of the submission pack as SVG:
 *   docs/generate/use-case-diagram.svg
 *   docs/generate/class-diagram.svg
 * Sizes are in points for a landscape A4 page (842 x 595).
 * Run: node docs/generate/build-svgs.cjs
 */
const fs = require('fs');
const path = require('path');

const INK = '#20434D';
const TEXT = '#173b3b';
const MUTED = '#6b7c79';
const FONT = 'Segoe UI, Arial, sans-serif';

const GREY = '#eeeeee';
const BLUE = '#cfe4f7';
const GREEN = '#d7efd2';
const YELLOW = '#fde9a8';
const ORANGE = '#ffd9c2';
const WHITE = '#ffffff';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function svgDoc(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">
<defs>
  <marker id="tri" markerWidth="12" markerHeight="12" refX="11" refY="6" orient="auto"><path d="M1,1 L11,6 L1,11 Z" fill="#ffffff" stroke="${INK}" stroke-width="1"/></marker>
  <marker id="arrow" markerWidth="8" markerHeight="8" refX="7.5" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${INK}"/></marker>
  <marker id="diamond" markerWidth="10" markerHeight="8" refX="0.5" refY="4" orient="auto"><path d="M0,4 L5,0 L10,4 L5,8 Z" fill="${INK}"/></marker>
</defs>
<rect width="${w}" height="${h}" fill="#ffffff"/>
${body}
</svg>`;
}

const text = (x, y, str, { size = 8, weight = 400, anchor = 'start', fill = TEXT, italic = false } = {}) =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''} fill="${fill}">${esc(str)}</text>`;

// =====================================================================
// Use case diagram
// =====================================================================
function actor(cx, headY, label) {
  const s = 1.1;
  return `<g stroke="${INK}" stroke-width="1.5" fill="none">
    <circle cx="${cx}" cy="${headY}" r="${6 * s}" fill="#fff"/>
    <line x1="${cx}" y1="${headY + 6 * s}" x2="${cx}" y2="${headY + 22 * s}"/>
    <line x1="${cx - 10 * s}" y1="${headY + 12 * s}" x2="${cx + 10 * s}" y2="${headY + 12 * s}"/>
    <line x1="${cx}" y1="${headY + 22 * s}" x2="${cx - 9 * s}" y2="${headY + 34 * s}"/>
    <line x1="${cx}" y1="${headY + 22 * s}" x2="${cx + 9 * s}" y2="${headY + 34 * s}"/>
  </g>${text(cx, headY + 46 * s, label, { size: 10, weight: 700, anchor: 'middle' })}`;
}

function wrap(str, max) {
  const words = String(str).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > max && line) { lines.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  return lines;
}

function oval(cx, cy, w, hgt, label, size = 7.5) {
  const lines = wrap(label, Math.max(10, Math.floor((w - 14) / (size * 0.52))));
  const body = lines.map((l, i) => text(cx, cy + (i - (lines.length - 1) / 2) * (size + 2) + size * 0.35, l, { size, anchor: 'middle' })).join('');
  return `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${hgt / 2}" fill="#fffdf6" stroke="${INK}" stroke-width="1"/>${body}`;
}

function useCaseSvg() {
  const W = 842; const H = 595;
  let b = '';
  b += text(40, 34, 'Use Case Diagram - Classroom Studio', { size: 17, weight: 700 });
  b += text(40, 50, 'Group: ______  Members & Reg #: ______________________', { size: 9, fill: MUTED });
  b += `<rect x="118" y="62" width="600" height="480" rx="8" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  b += text(418, 78, 'System boundary: Classroom Studio', { size: 11, weight: 700, anchor: 'middle' });

  // actors
  const teacher = { cx: 62, head: 140 };
  const admin = { cx: 62, head: 420 };
  const student = { cx: 780, head: 270 };
  b += actor(teacher.cx, teacher.head, 'Teacher');
  b += actor(admin.cx, admin.head, 'Admin');
  b += actor(student.cx, student.head, 'Student');

  const ovalW = 118; const ovalH = 28;
  const tx = 244; const sx = 650;
  const assoc = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="0.9"/>`;

  // Teacher ovals
  const teacherUcs = [
    'Create Class', 'Post Announcement', 'Create Classwork (Assignment / Quiz / Material / Question / Announcement)',
    'Grade Submission (with feedback)', 'View Class Gradebook', 'Mark Attendance', 'View Analytics',
    'Archive / Restore Class', 'Download / Export Files',
  ];
  teacherUcs.forEach((label, i) => {
    const cy = 112 + i * 38;
    b += oval(tx, cy, i === 2 ? 150 : ovalW, i === 2 ? 42 : ovalH, label, i === 2 ? 6.4 : 7.5);
    b += assoc(teacher.cx + 12, teacher.head + 16, tx - (i === 2 ? 75 : ovalW / 2), cy);
  });

  // include / extend ovals
  b += oval(430, 240, 128, 28, 'Select Grading Strategy');
  b += `<path d="M ${tx + ovalW / 2} 226 H 366" fill="none" stroke="${INK}" stroke-width="0.9" stroke-dasharray="4 3" marker-end="url(#arrow)"/>`;
  b += text(326, 222, '\u00abinclude\u00bb', { size: 7, italic: true, anchor: 'middle' });
  b += oval(430, 318, 118, 28, 'Apply Late Penalty');
  b += `<path d="M 371 318 L ${tx + ovalW / 2} 246" fill="none" stroke="${INK}" stroke-width="0.9" stroke-dasharray="4 3" marker-end="url(#arrow)"/>`;
  b += text(338, 288, '\u00abextend\u00bb', { size: 7, italic: true, anchor: 'middle' });

  // Admin ovals
  const adminUcs = ['Manage Users', 'Handle Support Requests', 'Admin Console (Overview / Audit / Settings)'];
  adminUcs.forEach((label, i) => {
    const cy = 446 + i * 38;
    b += oval(tx, cy, i === 2 ? 150 : ovalW, ovalH, label);
    b += assoc(admin.cx + 12, admin.head + 16, tx - (i === 2 ? 75 : ovalW / 2), cy);
  });
  // Admin inherits Teacher
  b += `<path d="M 34 428 V 160" fill="none" stroke="${INK}" stroke-width="1" marker-end="url(#tri)"/>`;
  b += `<line x1="34" y1="428" x2="52" y2="428" stroke="${INK}" stroke-width="1"/>`;
  b += `<line x1="34" y1="160" x2="52" y2="160" stroke="${INK}" stroke-width="1"/>`;
  b += text(40, 300, 'Admin inherits Teacher', { size: 6.5, fill: MUTED, anchor: 'middle' }).replace('x="40"', 'x="40" transform="rotate(-90 40 300)"');

  // Student ovals
  const studentUcs = [
    'Join Class (class code)', 'View To-do & Missing Work', 'Request Extension', 'Submit Assignment', 'Upload File',
    'Submit Quiz', 'Post Comment', 'View My Grades', 'Receive Notifications', 'Messages', 'View Calendar',
  ];
  studentUcs.forEach((label, i) => {
    const cy = 92 + i * 36;
    b += oval(sx, cy, 112, ovalH, label);
    b += assoc(student.cx - 12, student.head + 16, sx + 56, cy);
  });
  // extend arrows between Request Extension(3) -> Submit Assignment(4), Upload File(5) -> Submit Assignment(4)
  const yReq = 92 + 2 * 36; const ySub = 92 + 3 * 36; const yUp = 92 + 4 * 36;
  b += `<path d="M ${sx} ${yReq + 14} V ${ySub - 15}" fill="none" stroke="${INK}" stroke-width="0.9" stroke-dasharray="4 3" marker-end="url(#arrow)"/>`;
  b += text(sx + 4, (yReq + ySub) / 2 + 2, '\u00abextend\u00bb', { size: 6.5, italic: true });
  b += `<path d="M ${sx} ${yUp - 14} V ${ySub + 15}" fill="none" stroke="${INK}" stroke-width="0.9" stroke-dasharray="4 3" marker-end="url(#arrow)"/>`;
  b += text(sx + 4, (yUp + ySub) / 2 + 2, '\u00abextend\u00bb', { size: 6.5, italic: true });

  // footer legend
  b += text(118, 556, '\u00abinclude\u00bb = base use case ALWAYS uses it   \u00b7   \u00abextend\u00bb = optional / conditional add-on (arrow points to the base use case)', { size: 7.5 });
  b += text(118, 568, 'Hand-draw on A4 landscape: boundary box, 3 stick figures, ovals, solid lines for association, dashed arrows for include/extend.', { size: 7.5, fill: MUTED });
  return svgDoc(W, H, b);
}

// =====================================================================
// Class diagram
// =====================================================================
const COLS = [20, 155, 290, 425, 560, 695];
const WIDTH = 125;
const ROWS = [60, 140, 220, 310, 392, 472];

function classBox(x, y, { title, stereo = '', attrs = [], methods = [], fill = WHITE }) {
  const lh = 7.6;
  const pad = 3.5;
  const headH = stereo ? 18 : 12;
  const attrsH = attrs.length ? attrs.length * lh + pad : 0;
  const methodsH = methods.length ? methods.length * lh + pad : 0;
  const hgt = headH + attrsH + methodsH;
  let out = `<rect x="${x}" y="${y}" width="${WIDTH}" height="${hgt}" fill="${fill}" stroke="${INK}" stroke-width="1"/>`;
  out += `<line x1="${x}" y1="${y + headH}" x2="${x + WIDTH}" y2="${y + headH}" stroke="${INK}" stroke-width="0.8"/>`;
  if (attrs.length && methods.length) out += `<line x1="${x}" y1="${y + headH + attrsH}" x2="${x + WIDTH}" y2="${y + headH + attrsH}" stroke="${INK}" stroke-width="0.8"/>`;
  out += text(x + WIDTH / 2, y + 9, title, { size: 7.6, weight: 700, anchor: 'middle' });
  if (stereo) out += text(x + WIDTH / 2, y + 15.5, '\u00ab' + stereo + '\u00bb', { size: 5.8, anchor: 'middle', italic: true, fill: MUTED });
  attrs.forEach((a, i) => { out += text(x + 3, y + headH + 6.5 + i * lh, a, { size: 5.9 }); });
  methods.forEach((m, i) => { out += text(x + 3, y + headH + attrsH + 6.5 + i * lh, m, { size: 5.9 }); });
  return { svg: out, x, y, w: WIDTH, h: hgt, cx: x + WIDTH / 2, top: y, bottom: y + hgt, left: x, right: x + WIDTH };
}

function classDiagramSvg() {
  const W = 842; const H = 595;
  let b = text(20, 26, 'Class Diagram - Classroom Studio (updated from the project code)', { size: 13, weight: 700 });
  b += text(20, 38, 'Group: ______  Members & Reg #: ______________________', { size: 8, fill: MUTED });

  const boxes = {};
  const add = (key, col, row, spec) => { boxes[key] = classBox(COLS[col], ROWS[row], spec); b += boxes[key].svg; };

  // row 1 - accounts
  add('Account', 0, 0, { title: 'Account', stereo: 'abstract', attrs: ['-id: String', '-name: String', '-school: String'], methods: ['+getRole(): String', '+canTeach(): bool', '+canAdminister(): bool'], fill: GREY });
  add('Student', 1, 0, { title: 'Student', methods: ['+getRole(): String'], fill: GREY });
  add('Teacher', 2, 0, { title: 'Teacher', methods: ['+getRole(): String', '+canTeach(): bool'], fill: GREY });
  add('Admin', 3, 0, { title: 'Admin', methods: ['+getRole(): String', '+canAdminister(): bool'], fill: GREY });
  add('AccountFactory', 4, 0, { title: 'AccountFactory', stereo: 'Factory', methods: ['+fromUser(doc): Account'], fill: GREEN });

  // row 2 - observer
  add('Subject', 0, 1, { title: 'Subject', stereo: 'abstract', attrs: ['-observers: Observer[]'], methods: ['+attach(o)', '+detach(o)', '+notifyObservers(e)'], fill: BLUE });
  add('ClassRoomSubject', 1, 1, { title: 'ClassRoomSubject', stereo: 'ConcreteSubject', attrs: ['-classId: String', '-title: String'], fill: BLUE });
  add('Observer', 2, 1, { title: 'Observer', stereo: 'abstract', attrs: ['-account: Account'], methods: ['+update(event): Array', '+wants(event): bool'], fill: BLUE });
  add('StudentObserver', 3, 1, { title: 'StudentObserver', stereo: 'ConcreteObserver', methods: ['+update(event): Array'], fill: BLUE });
  add('TeacherObserver', 4, 1, { title: 'TeacherObserver', stereo: 'ConcreteObserver', methods: ['+update(event): Array'], fill: BLUE });

  // row 3 - composite + factory
  add('ClassComponent', 0, 2, { title: 'ClassComponent', stereo: 'abstract', methods: ['+countPending(id): int', '+getTotalMark(id): Number', '+maxMark(): Number', '+summary(id): Object'], fill: YELLOW });
  add('PostLeaf', 1, 2, { title: 'PostLeaf', stereo: 'Leaf', attrs: ['-post: ClassPost', '-states: Array'], methods: ['+stateFor(id): Object'], fill: YELLOW });
  add('TopicComposite', 2, 2, { title: 'TopicComposite', stereo: 'Composite', attrs: ['-name: String', '-children: ClassComponent[]'], methods: ['+add(c): ClassComponent'], fill: YELLOW });
  add('ClassComposite', 3, 2, { title: 'ClassComposite', stereo: 'Composite root', methods: ['+report(id): Array'], fill: YELLOW });
  add('ClassRoom', 4, 2, { title: 'ClassRoom', attrs: ['-students: Map', '-subject: ClassRoomSubject'], methods: ['+addStudent(s)', '+addTopic(name)', '+notifyObservers(e)', '+countPending(id)', '+getTotalMark(id)'], fill: YELLOW });
  add('PostFactory', 5, 2, { title: 'PostFactory', stereo: 'Creator', attrs: ['-registry: Map'], methods: ['+create(type, p)', '+register(type, Ctor)', '+types(): String[]'], fill: GREEN });

  // row 4 - classwork hierarchy
  add('ClassPost', 0, 3, { title: 'ClassPost', stereo: 'abstract', attrs: ['-type: String', '-title: String', '-dueAt: Date'], methods: ['+acceptsSubmissions()', '+displayType(): String', '+maxScore(): Number'], fill: GREEN });
  add('AssignmentPost', 1, 3, { title: 'AssignmentPost', stereo: 'ConcreteProduct', methods: ['+acceptsSubmissions()', '+displayType(): String'], fill: GREEN });
  add('QuizPost', 2, 3, { title: 'QuizPost', stereo: 'ConcreteProduct', attrs: ['-questionCount: Number'], methods: ['+acceptsSubmissions()'], fill: GREEN });
  add('MaterialPost', 3, 3, { title: 'MaterialPost', stereo: 'ConcreteProduct', attrs: ['-materialCount: Number'], methods: ['+acceptsSubmissions()'], fill: GREEN });
  add('QuestionPost', 4, 3, { title: 'QuestionPost', stereo: 'ConcreteProduct', methods: ['+displayType(): String'], fill: GREEN });
  add('AnnouncementPost', 5, 3, { title: 'AnnouncementPost', stereo: 'ConcreteProduct', methods: ['+acceptsSubmissions()'], fill: GREEN });

  // row 5 - grading strategy + submission
  add('GradingScheme', 0, 4, { title: 'GradingScheme', stereo: 'abstract', attrs: ['+pointsPossible: Number'], methods: ['+percent(p): Number', '+label(p): String'], fill: ORANGE });
  add('PointsScheme', 1, 4, { title: 'PointsScheme', stereo: 'ConcreteStrategy', methods: ['+label(p): String'], fill: ORANGE });
  add('PercentScheme', 2, 4, { title: 'PercentScheme', stereo: 'ConcreteStrategy', methods: ['+label(p): String'], fill: ORANGE });
  add('LetterScheme', 3, 4, { title: 'LetterScheme', stereo: 'ConcreteStrategy', methods: ['+label(p): String'], fill: ORANGE });
  add('PassFailScheme', 4, 4, { title: 'PassFailScheme', stereo: 'ConcreteStrategy', methods: ['+label(p): String'], fill: ORANGE });
  add('Submission', 5, 4, { title: 'Submission', attrs: ['-points: Number', '-feedback: String'], methods: ['+applyGrade(actor, g)', '+toGrade(): Object'], fill: WHITE });

  // row 6 - late penalty + extension
  add('LatePenaltyPolicy', 0, 5, { title: 'LatePenaltyPolicy', stereo: 'abstract', attrs: ['+percentPerDay: Number'], methods: ['+penaltyPercent(d)', '+apply(p, d): Number'], fill: ORANGE });
  add('NoPenalty', 1, 5, { title: 'NoPenalty', stereo: 'ConcreteStrategy', methods: ['+penaltyPercent(d)'], fill: ORANGE });
  add('FlatPenalty', 2, 5, { title: 'FlatPenalty', stereo: 'ConcreteStrategy', methods: ['+penaltyPercent(d)'], fill: ORANGE });
  add('DailyPenalty', 3, 5, { title: 'DailyPenalty', stereo: 'ConcreteStrategy', methods: ['+penaltyPercent(d)'], fill: ORANGE });
  add('ExtensionRequest', 4, 5, { title: 'ExtensionRequest', attrs: ['-classwork: ObjectId', '-status: String', '-extendedDueAt: Date'], methods: ['+effectiveDueAt(cw, st, due): Date'], fill: WHITE });

  const B = boxes;
  const line = (d, { dash = false, marker = '', width = 0.9 } = {}) =>
    `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width}"${dash ? ' stroke-dasharray="4 3"' : ''}${marker ? ` marker-end="url(#${marker})"` : ''}/>`;

  // accounts: inheritance bus above row 1
  b += line(`M ${B.Admin.cx} ${B.Admin.top} V 52 H ${B.Account.cx} V ${B.Account.top}`, { marker: 'tri' });
  b += line(`M ${B.Student.cx} ${B.Student.top} V 52`);
  b += line(`M ${B.Teacher.cx} ${B.Teacher.top} V 52`);
  // account factory -> account
  b += line(`M ${B.AccountFactory.cx} ${B.AccountFactory.top} V 44 H ${B.Account.cx + 30} V ${B.Account.top}`, { dash: true, marker: 'arrow' });

  // observer: inheritance below row 2
  b += line(`M ${B.ClassRoomSubject.cx} ${B.ClassRoomSubject.bottom} V 206 H ${B.Subject.cx} V ${B.Subject.bottom}`, { marker: 'tri' });
  b += line(`M ${B.StudentObserver.cx} ${B.StudentObserver.bottom} V 198 H ${B.Observer.cx} V ${B.Observer.bottom}`, { marker: 'tri' });
  b += line(`M ${B.TeacherObserver.cx} ${B.TeacherObserver.bottom} V 212 H ${B.Observer.cx + 20} V ${B.Observer.bottom}`, { marker: 'tri' });
  // subject notifies observer (association above row 2)
  b += line(`M ${B.Subject.cx} ${B.Subject.top} V 137 H ${B.Observer.cx} V ${B.Observer.top}`);
  b += text((B.Subject.cx + B.Observer.cx) / 2, 134, 'notifies', { size: 6, fill: MUTED, anchor: 'middle' });

  // composite: inheritance below row 3
  b += line(`M ${B.PostLeaf.cx} ${B.PostLeaf.bottom} V 302 H ${B.ClassComponent.cx} V ${B.ClassComponent.bottom}`, { marker: 'tri' });
  b += line(`M ${B.TopicComposite.cx} ${B.TopicComposite.bottom} V 302`);
  // ClassComposite inherits TopicComposite (same row, direct)
  b += line(`M ${B.ClassComposite.left} ${B.ClassComposite.y + 10} H ${B.TopicComposite.right}`, { marker: 'tri' });
  // ClassRoom composes ClassComposite and ClassRoomSubject (diamond at the whole = ClassRoom)
  b += line(`M ${B.ClassComposite.right} ${B.ClassComposite.y + 12} H ${B.ClassRoom.left}`, { marker: 'diamond' });
  b += line(`M ${B.ClassRoomSubject.cx} ${B.ClassRoomSubject.bottom} V 214 H ${B.ClassRoom.cx} V ${B.ClassRoom.top}`, { marker: 'diamond' });

  // classwork: inheritance below row 4
  b += line(`M ${B.AssignmentPost.cx} ${B.AssignmentPost.bottom} V 380 H ${B.ClassPost.cx} V ${B.ClassPost.bottom}`, { marker: 'tri' });
  b += line(`M ${B.QuizPost.cx} ${B.QuizPost.bottom} V 380`);
  b += line(`M ${B.MaterialPost.cx} ${B.MaterialPost.bottom} V 380`);
  b += line(`M ${B.QuestionPost.cx} ${B.QuestionPost.bottom} V 380`);
  b += line(`M ${B.AnnouncementPost.cx} ${B.AnnouncementPost.bottom} V 380`);
  // post factory -> class post (dependency routed between rows 3 and 4)
  b += line(`M ${B.PostFactory.cx} ${B.PostFactory.bottom} V 306 H ${B.ClassPost.cx} V ${B.ClassPost.top}`, { dash: true, marker: 'arrow' });

  // grading: inheritance below row 5
  b += line(`M ${B.PointsScheme.cx} ${B.PointsScheme.bottom} V 452 H ${B.GradingScheme.cx} V ${B.GradingScheme.bottom}`, { marker: 'tri' });
  b += line(`M ${B.PercentScheme.cx} ${B.PercentScheme.bottom} V 452`);
  b += line(`M ${B.LetterScheme.cx} ${B.LetterScheme.bottom} V 452`);
  b += line(`M ${B.PassFailScheme.cx} ${B.PassFailScheme.bottom} V 452`);
  // late penalty: inheritance below row 6
  b += line(`M ${B.NoPenalty.cx} ${B.NoPenalty.bottom} V 534 H ${B.LatePenaltyPolicy.cx} V ${B.LatePenaltyPolicy.bottom}`, { marker: 'tri' });
  b += line(`M ${B.FlatPenalty.cx} ${B.FlatPenalty.bottom} V 534`);
  b += line(`M ${B.DailyPenalty.cx} ${B.DailyPenalty.bottom} V 534`);

  // legend
  const legend = [['Composite', YELLOW], ['Observer', BLUE], ['Factory', GREEN], ['Strategy', ORANGE], ['Accounts', GREY]];
  legend.forEach(([label, color], i) => {
    const x = 20 + i * 118;
    b += `<rect x="${x}" y="552" width="11" height="11" rx="3" fill="${color}" stroke="${INK}" stroke-width="0.6"/>`;
    b += text(x + 16, 561, label, { size: 8 });
  });
  b += text(842 - 20, 561, 'Pattern roles are written as \u00abstereotypes\u00bb on each class box', { size: 7, fill: MUTED, anchor: 'end' });
  return svgDoc(W, H, b);
}

const dir = __dirname;
fs.writeFileSync(path.join(dir, 'use-case-diagram.svg'), useCaseSvg());
fs.writeFileSync(path.join(dir, 'class-diagram.svg'), classDiagramSvg());
console.log('written: use-case-diagram.svg, class-diagram.svg');
