'use strict';

/* eslint-disable no-console */
const { User, Class, Enrollment, Classwork, Submission, Attendance, Notification, Conversation, Message, Comment, Group } = require('../models');
const { storeUpload } = require('./files');

const PALETTE = ['#338F83', '#CF6349', '#F6A36A', '#20434D', '#7C6F9B', '#4A90A4', '#8E6C88', '#5B8C5A'];

async function makeUser({ name, email, password, role, school, bio = '' }) {
  let user = await User.findOne({ email });
  if (user) return user;
  user = await User.create({ name, email, passwordHash: await User.hashPassword(password), role, school: school || 'Northstar University', bio, isDemo: true });
  return user;
}

async function makeClass(spec) {
  let klass = await Class.findOne({ title: spec.title, owner: spec.owner });
  if (klass) return klass;
  klass = await Class.create(spec);
  await Enrollment.create({ class: klass._id, user: spec.owner, role: 'teacher', status: 'active' });
  return klass;
}

async function enroll(klass, user, role = 'student') {
  const existing = await Enrollment.findOne({ class: klass._id, user: user._id });
  if (existing) return existing;
  return Enrollment.create({ class: klass._id, user: user._id, role, status: 'active' });
}

async function seed(opts = {}) {
  const force = !!opts.force;
  const existingCount = await User.countDocuments();
  if (!force && existingCount > 5) {
    console.log('[seed] data already present, skipping.');
    return null;
  }

  const admin = await makeUser({ name: 'Admin User', email: 'admin@classroom.local', password: 'Admin12345!', role: 'admin', bio: 'Platform administrator for Northstar University.' });
  const teacher = await makeUser({ name: 'Dr. Evelyn Reed', email: 'teacher@classroom.local', password: 'Teacher12345!', role: 'teacher', bio: 'Biology & interdisciplinary sciences. Office hours Tue/Thu 2-4pm.' });
  const teacher2 = await makeUser({ name: 'Prof. Marcus Hale', email: 'marcus.hale@classroom.local', password: 'Teacher12345!', role: 'teacher', bio: 'Computer science and HCI. Loves practical projects.' });
  const alex = await makeUser({ name: 'Alex Johnson', email: 'student@classroom.local', password: 'Student12345!', role: 'student', bio: 'CS + Bio double major. Interested in bioinformatics.' });

  const students = await Promise.all([
    alex,
    makeUser({ name: 'Olivia Martin', email: 'olivia@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Noah Williams', email: 'noah@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Sophia Bennett', email: 'sophia@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Marcus Chen', email: 'marcus.chen@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Maya Okafor', email: 'maya@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Liam Patel', email: 'liam@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Emma Garcia', email: 'emma@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'James Kim', email: 'james@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Ava Nguyen', email: 'ava@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Ethan Brown', email: 'ethan@classroom.local', password: 'Student12345!', role: 'student' }),
    makeUser({ name: 'Isabella Rossi', email: 'isabella@classroom.local', password: 'Student12345!', role: 'student' }),
  ]);

  const specs = [
    { title: 'Molecular Biology', code: 'BIO 241', section: 'Section A', room: 'Science 410', joinCode: 'BIO-7K2', color: PALETTE[0], owner: teacher._id, description: 'Introduction to molecular biology, cell signaling, genetics, and lab techniques.', meetingInfo: 'Mon/Wed 10:00-11:30 AM', commentBank: [{ label: 'Good work', text: 'Strong work overall. Clear reasoning and good evidence.' }, { label: 'Cite sources', text: 'Please add citations for key claims and data sources.' }] },
    { title: 'Human-Computer Interaction', code: 'CS 305', section: 'Section A', room: 'Tech 204', joinCode: 'CS3-305', color: PALETTE[1], owner: teacher2._id, description: 'Usability, interaction design, prototyping, and user research methods.', meetingInfo: 'Tue/Thu 1:00-2:30 PM', commentBank: [{ label: 'Great UX', text: 'Nice user-centered reasoning and clear flow.' }] },
    { title: 'Modern World History', code: 'HIS 218', section: 'Section B', room: 'Humanities 118', joinCode: 'HIS-218', color: PALETTE[2], owner: teacher._id, description: 'The modern world, 1750-present: revolutions, empires, and global change.', meetingInfo: 'Mon/Wed/Fri 9:00-9:50 AM' },
    { title: 'Applied Statistics', code: 'STAT 201', section: 'Section A', room: 'Math 302', joinCode: 'STA-201', color: PALETTE[3], owner: teacher2._id, description: 'Probability, inference, regression, and data analysis for real problems.', meetingInfo: 'Tue/Thu 9:30-10:45 AM' },
    { title: 'English Composition', code: 'ENG 102', section: 'Section C', room: 'Liberal Arts 12', joinCode: 'ENG-102', color: PALETTE[5], owner: teacher._id, description: 'Academic writing, argumentation, revision, and research literacy.', meetingInfo: 'Mon/Wed 2:00-3:15 PM' },
    { title: 'Introduction to Programming', code: 'CS 101', section: 'Section B', room: 'Tech 110', joinCode: 'CS1-101', color: PALETTE[6], owner: teacher2._id, description: 'Foundations of programming with Python: problem solving, data, and control flow.', meetingInfo: 'Tue/Thu 3:00-4:15 PM' },
  ];

  const activeClasses = [];
  for (const s of specs) {
    const klass = await makeClass(s);
    activeClasses.push(klass);
    for (const st of students) await enroll(klass, st);
  }
  // second teacher co-teaches first class
  await enroll(activeClasses[0], teacher2, 'teacher');

  const art = await makeClass({ title: 'Studio Art (Archived)', code: 'ART 101', section: 'Section A', room: 'Art 101', joinCode: 'ART-101', color: PALETTE[4], owner: teacher._id, archived: true, description: 'A past semester, archived.', meetingInfo: 'Fri 1:00-3:00 PM' });
  for (const st of students.slice(0, 8)) await enroll(art, st);
  await Classwork.create({ class: art._id, type: 'assignment', title: 'Final Portfolio', topic: 'Final', dueAt: new Date(Date.now() - 30 * 86400000), pointsPossible: 100, state: 'published', createdBy: teacher._id });

  const [bio, hci, hist, stat, eng, cs] = activeClasses;

  // groups for BIO
  try {
    const g = await Group.create({ class: bio._id, name: 'Lab Groups', createdBy: teacher._id, groups: [
      { name: 'Group A', members: [students[0]._id, students[1]._id, students[2]._id] },
      { name: 'Group B', members: [students[3]._id, students[4]._id, students[5]._id] },
      { name: 'Group C', members: [students[6]._id, students[7]._id, students[8]._id] },
      { name: 'Group D', members: [students[9]._id, students[10]._id, students[11]._id] },
    ] });
    void g;
  } catch (e) { console.warn('[seed] groups skipped:', e.message); }

  let materialRef = { kind: 'link', name: 'Cell signaling review (NCBI)', url: 'https://www.ncbi.nlm.nih.gov/books/NBK26813/', mimeType: 'text/uri-list', size: 0 };
  let syllabusRef = { kind: 'link', name: 'Course syllabus', url: 'https://example.edu/syllabus', mimeType: 'text/uri-list', size: 0 };
  try {
    const up = await storeUpload({ buffer: Buffer.from('# Cell Signaling\n\nReview key pathways before class.\n- GPCRs\n- RTKs\n- Ion channels\n', 'utf8'), filename: 'cell-signaling-notes.md', mimeType: 'text/markdown', uploader: teacher._id, classId: bio._id, context: 'material' });
    materialRef = { upload: up._id, name: up.filename, mimeType: up.mimeType, size: up.size, kind: 'file', url: '' };
    const up2 = await storeUpload({ buffer: Buffer.from('Syllabus\n\nWeek 1: Intro\nWeek 2: Signaling\nWeek 3: Genetics\nWeek 4: Midterm\n', 'utf8'), filename: 'bio241-syllabus.txt', mimeType: 'text/plain', uploader: teacher._id, classId: bio._id, context: 'material' });
    syllabusRef = { upload: up2._id, name: up2.filename, mimeType: up2.mimeType, size: up2.size, kind: 'file', url: '' };
  } catch (e) { /* gridfs fallback */ }

  const mk = async (klass, data) => Classwork.create({ class: klass._id, createdBy: (klass.owner.equals(teacher2._id) ? teacher2._id : teacher._id), ...data });

  // BIO
  const bioA1 = await mk(bio, { type: 'assignment', title: 'Cell Signaling Lab Report', description: 'Write a 1000-word lab report on cell signaling pathways. Include figures and cite at least 3 sources.', topic: 'Unit 1: Signaling', dueAt: new Date(Date.now() + 24 * 3600 * 1000), pointsPossible: 100, state: 'published', materials: [materialRef], gradingCategory: 'Labs' });
  const bioA2 = await mk(bio, { type: 'assignment', title: 'Protein Structure Worksheet', description: 'Complete the worksheet on primary to quaternary protein structure.', topic: 'Unit 1: Signaling', dueAt: new Date(Date.now() + 3 * 86400000), pointsPossible: 40, state: 'published', gradingCategory: 'Homework' });
  const bioA3 = await mk(bio, { type: 'assignment', title: 'Mitosis vs Meiosis Reflection', description: 'Short reflection (300 words) comparing mitosis and meiosis.', topic: 'Unit 2: Genetics', dueAt: new Date(Date.now() - 2 * 86400000), pointsPossible: 25, state: 'published', gradingCategory: 'Homework' });
  await mk(bio, { type: 'material', title: 'Lecture Slides: Signal Transduction', description: 'Review before class.', topic: 'Unit 1: Signaling', state: 'published', materials: [materialRef, syllabusRef] });
  await mk(bio, { type: 'material', title: 'Lab Safety Checklist', description: 'Must read before lab sessions.', topic: 'Lab', state: 'published', materials: [syllabusRef] });
  await mk(bio, { type: 'quiz', title: 'Unit 1 Knowledge Check', topic: 'Unit 1: Signaling', pointsPossible: 10, state: 'published', quiz: { shuffleQuestions: false, shuffleOptions: true, timeLimitMinutes: 15, questions: [
    { prompt: 'Which receptor type opens an ion channel when a ligand binds?', type: 'multiple_choice', points: 2, options: [{ text: 'GPCR', correct: false }, { text: 'Ligand-gated ion channel', correct: true }, { text: 'Receptor tyrosine kinase', correct: false }] },
    { prompt: 'GPCRs are associated with G-proteins.', type: 'true_false', points: 2, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
    { prompt: 'Name one second messenger.', type: 'short_answer', points: 3, acceptedAnswers: ['cAMP', 'cyclic AMP', 'calcium', 'ca2+', 'ip3', 'dag'] },
    { prompt: 'Phosphorylation can activate or deactivate proteins.', type: 'true_false', points: 3, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
  ] } });
  await mk(bio, { type: 'question', title: 'Discussion: Why is cell signaling important in medicine?', description: 'Post one example of a drug that targets a signaling pathway.', topic: 'Unit 1: Signaling', state: 'published', pointsPossible: 10, dueAt: new Date(Date.now() + 5 * 86400000) });
  await mk(bio, { type: 'assignment', title: 'Midterm Study Guide (Draft)', description: 'Draft study guide - not visible to students yet.', topic: 'Exam Prep', dueAt: new Date(Date.now() + 14 * 86400000), pointsPossible: 0, state: 'draft' });

  // HCI
  const hciA1 = await mk(hci, { type: 'assignment', title: 'Usability Audit of a Mobile App', description: 'Pick a mobile app and perform a heuristic evaluation (Nielsen).', topic: 'Week 2', dueAt: new Date(Date.now() + 2 * 86400000), pointsPossible: 50, state: 'published', gradingCategory: 'Projects' });
  await mk(hci, { type: 'assignment', title: 'Persona & Journey Map', description: 'Create one persona and a journey map for your project.', topic: 'Week 3', dueAt: new Date(Date.now() + 6 * 86400000), pointsPossible: 40, state: 'published', gradingCategory: 'Projects' });
  await mk(hci, { type: 'material', title: 'Figma Starter Template', description: 'Use this template for wireframes.', topic: 'Resources', state: 'published', materials: [{ kind: 'link', name: 'Figma', url: 'https://www.figma.com', mimeType: 'text/uri-list', size: 0 }] });
  await mk(hci, { type: 'quiz', title: 'Nielsen Heuristics Quiz', topic: 'Week 2', pointsPossible: 10, state: 'published', quiz: { shuffleOptions: true, timeLimitMinutes: 10, questions: [
    { prompt: 'How many Nielsen usability heuristics are there?', type: 'multiple_choice', points: 5, options: [{ text: '5', correct: false }, { text: '10', correct: true }, { text: '12', correct: false }] },
    { prompt: 'Visibility of system status is a heuristic.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
  ] } });
  await mk(hci, { type: 'question', title: 'What makes a good error message?', description: 'Share an example of a helpful or harmful error message.', topic: 'Week 2', state: 'published', dueAt: new Date(Date.now() + 4 * 86400000) });

  // History
  const hisA1 = await mk(hist, { type: 'assignment', title: 'Primary Source Analysis', description: 'Analyze the provided primary source and answer the guiding questions.', topic: 'Unit 1', dueAt: new Date(Date.now() + 4 * 86400000), pointsPossible: 60, state: 'published' });
  await mk(hist, { type: 'assignment', title: 'Revolution Timeline', description: 'Create a timeline of key events (1750-1850).', topic: 'Unit 1', dueAt: new Date(Date.now() - 1 * 86400000), pointsPossible: 30, state: 'published' });
  await mk(hist, { type: 'material', title: 'Week 1 Readings', description: 'Read chapters 1-2 before Monday.', topic: 'Unit 1', state: 'published' });
  await mk(hist, { type: 'question', title: 'Discussion: Causes of the French Revolution', description: 'Which cause was most significant? Reply with evidence.', topic: 'Unit 1', state: 'published', dueAt: new Date(Date.now() + 2 * 86400000) });

  // Stats
  const stA1 = await mk(stat, { type: 'assignment', title: 'Regression Homework', description: 'Complete problems 1-10 on linear regression.', topic: 'Unit 2', dueAt: new Date(Date.now() + 3 * 86400000), pointsPossible: 50, state: 'published' });
  await mk(stat, { type: 'assignment', title: 'Probability Problem Set', description: 'Problems on conditional probability and Bayes theorem.', topic: 'Unit 1', dueAt: new Date(Date.now() - 3 * 86400000), pointsPossible: 40, state: 'published' });
  await mk(stat, { type: 'material', title: 'Formula Sheet', description: 'Reference sheet for exams.', topic: 'Resources', state: 'published' });
  await mk(stat, { type: 'quiz', title: 'Probability Quick Check', topic: 'Unit 1', pointsPossible: 10, state: 'published', quiz: { timeLimitMinutes: 10, questions: [
    { prompt: 'P(A and B) = P(A)P(B) when A and B are independent.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
    { prompt: 'A p-value below 0.05 always proves the hypothesis.', type: 'true_false', points: 5, options: [{ text: 'True', correct: false }, { text: 'False', correct: true }] },
  ] } });

  // English
  const engA1 = await mk(eng, { type: 'assignment', title: 'Argumentative Essay Draft', description: 'Submit a 1200-word draft. Include thesis and at least 3 sources.', topic: 'Essay 1', dueAt: new Date(Date.now() + 5 * 86400000), pointsPossible: 100, state: 'published' });
  await mk(eng, { type: 'material', title: 'Thesis Statement Guide', description: 'How to write a strong thesis.', topic: 'Resources', state: 'published' });
  await mk(eng, { type: 'question', title: 'What topic are you choosing for Essay 1?', description: 'Share your topic and working thesis.', topic: 'Essay 1', state: 'published', dueAt: new Date(Date.now() + 1 * 86400000) });

  // CS101
  const csA1 = await mk(cs, { type: 'assignment', title: 'Python Basics: Variables & Loops', description: 'Complete the coding exercises in the attached notebook.', topic: 'Week 1', dueAt: new Date(Date.now() + 2 * 86400000), pointsPossible: 30, state: 'published' });
  await mk(cs, { type: 'assignment', title: 'Functions Practice', description: 'Write 5 functions as specified.', topic: 'Week 2', dueAt: new Date(Date.now() + 7 * 86400000), pointsPossible: 40, state: 'published' });
  await mk(cs, { type: 'material', title: 'Python Setup Guide', description: 'Install Python and VS Code.', topic: 'Resources', state: 'published', materials: [{ kind: 'link', name: 'Python downloads', url: 'https://www.python.org/downloads/', mimeType: 'text/uri-list', size: 0 }] });
  await mk(cs, { type: 'quiz', title: 'Python Syntax Check', topic: 'Week 1', pointsPossible: 10, state: 'published', quiz: { shuffleOptions: true, timeLimitMinutes: 8, questions: [
    { prompt: 'Which keyword defines a function in Python?', type: 'multiple_choice', points: 5, options: [{ text: 'func', correct: false }, { text: 'def', correct: true }, { text: 'function', correct: false }] },
    { prompt: 'Python uses indentation to define blocks.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
  ] } });

  // Submissions across classes
  const grade = (pts, possible, feedback) => ({ points: pts, pointsPossible: possible, feedback, gradedAt: new Date(), returnedAt: new Date() });
  for (let i = 0; i < students.length; i++) {
    const st = students[i];
    // BIO A1
    if (i < 9) {
      await Submission.create({ classwork: bioA1._id, class: bio._id, student: st._id, text: `${st.name} lab report draft.`, status: i < 7 ? 'returned' : 'submitted', submittedAt: new Date(Date.now() - (i + 1) * 3600000), late: i === 6, grade: i < 7 ? grade(72 + i * 3, 100, i % 2 ? 'Good analysis, tighten conclusion.' : 'Clear structure and strong evidence.') : undefined });
    }
    // BIO A3 (past due)
    if (i < 10) {
      await Submission.create({ classwork: bioA3._id, class: bio._id, student: st._id, text: `Reflection by ${st.name}.`, status: 'returned', submittedAt: new Date(Date.now() - (3 * 86400000) + i * 600000), late: i > 7, grade: grade(18 + (i % 7), 25, 'Nice comparison.') });
    }
    // HCI A1
    if (i < 8) {
      await Submission.create({ classwork: hciA1._id, class: hci._id, student: st._id, text: `Usability audit by ${st.name}.`, status: i < 5 ? 'returned' : 'submitted', submittedAt: new Date(Date.now() - (2 + i) * 3600000), grade: i < 5 ? grade(38 + i * 2, 50, 'Good heuristic coverage.') : undefined });
    }
    // Stats A2 past due
    if (i < 9) {
      await Submission.create({ classwork: stA1._id, class: stat._id, student: st._id, text: `Homework by ${st.name}.`, status: i < 6 ? 'returned' : 'submitted', submittedAt: new Date(Date.now() - 5 * 3600000), grade: i < 6 ? grade(35 + i * 2, 50, 'Solid work.') : undefined });
    }
    // History A1
    if (i < 7) {
      await Submission.create({ classwork: hisA1._id, class: hist._id, student: st._id, text: `Source analysis by ${st.name}.`, status: 'submitted', submittedAt: new Date(Date.now() - 4 * 3600000) });
    }
    // CS A1
    if (i < 10) {
      await Submission.create({ classwork: csA1._id, class: cs._id, student: st._id, text: `Python exercises by ${st.name}.`, status: i < 8 ? 'returned' : 'submitted', submittedAt: new Date(Date.now() - 6 * 3600000), grade: i < 8 ? grade(24 + (i % 6), 30, 'Nice job.') : undefined });
    }
    // English A1
    if (i < 6) {
      await Submission.create({ classwork: engA1._id, class: eng._id, student: st._id, text: `Essay draft by ${st.name}.`, status: 'submitted', submittedAt: new Date(Date.now() - 8 * 3600000) });
    }
  }

  // Attendance for several classes and dates
  const today = new Date();
  const dayUTC = (offset) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset));
  for (const klass of [bio, hci, hist, stat, eng, cs]) {
    for (let d = -5; d <= 0; d++) {
      const records = students.map((st, i) => ({ student: st._id, status: (i + Math.abs(d)) % 9 === 0 ? 'absent' : (i + Math.abs(d)) % 7 === 0 ? 'tardy' : 'present' }));
      try { await Attendance.create({ class: klass._id, sessionDate: dayUTC(d), takenBy: klass.owner, records }); } catch (e) { /* unique per day */ }
    }
  }

  // Stream comments / announcements
  try {
    await Comment.create({ class: bio._id, scope: 'class', author: teacher._id, body: 'Welcome to Molecular Biology! Please review the syllabus and lab safety checklist before our first lab.' });
    await Comment.create({ class: bio._id, scope: 'class', author: teacher._id, body: 'Reminder: Lab report is due tomorrow. Office hours are open today 2-4pm.' });
    await Comment.create({ class: bio._id, scope: 'class', author: students[1]._id, body: 'Is the lab report single-spaced or double-spaced?' });
    await Comment.create({ class: hci._id, scope: 'class', author: teacher2._id, body: 'Welcome to HCI! Bring a laptop for Thursday’s prototyping session.' });
    await Comment.create({ class: cs._id, scope: 'class', author: teacher2._id, body: 'Python setup guide is posted. Please install Python 3 before next class.' });
  } catch (e) { console.warn('[seed] comments skipped:', e.message); }

  // Conversations/messages
  try {
    const conv = await Conversation.create({ participants: [teacher._id, alex._id].sort(), class: bio._id, title: 'Molecular Biology', lastMessageAt: new Date(), lastMessagePreview: 'Welcome to Molecular Biology!' });
    await Message.create({ conversation: conv._id, sender: teacher._id, body: 'Welcome to Molecular Biology! Office hours are Tuesdays 2-4pm.', readBy: [teacher._id] });
    await Message.create({ conversation: conv._id, sender: alex._id, body: 'Thank you Dr. Reed! I had a question about the lab report rubric.', readBy: [alex._id] });
    await Message.create({ conversation: conv._id, sender: teacher._id, body: 'Happy to help. Focus on the methods and results sections first.', readBy: [teacher._id] });
    const conv2 = await Conversation.create({ participants: [teacher2._id, alex._id].sort(), class: hci._id, title: 'HCI Project', lastMessageAt: new Date(), lastMessagePreview: 'Sure, bring your draft on Thursday.' });
    await Message.create({ conversation: conv2._id, sender: alex._id, body: 'Can I get feedback on my app choice for the usability audit?', readBy: [alex._id] });
    await Message.create({ conversation: conv2._id, sender: teacher2._id, body: 'Sure, bring your draft on Thursday.', readBy: [teacher2._id] });
  } catch (e) { console.warn('[seed] messages skipped:', e.message); }

  // Notifications
  const notifs = [
    { type: 'classwork', title: 'Dr. Evelyn Reed posted an assignment: Cell Signaling Lab Report', body: 'Due tomorrow', link: `/classes/${bio._id}/classwork/${bioA1._id}` },
    { type: 'classwork', title: 'New quiz: Unit 1 Knowledge Check', body: 'BIO 241 - 15 min', link: `/classes/${bio._id}` },
    { type: 'grade', title: 'Graded: Mitosis vs Meiosis Reflection', body: '23/25 - Nice comparison.', link: `/classes/${bio._id}/classwork/${bioA3._id}` },
    { type: 'comment', title: 'Dr. Evelyn Reed commented in Molecular Biology', body: 'Reminder: Lab report is due tomorrow...', link: `/classes/${bio._id}` },
    { type: 'message', title: 'New message from Prof. Marcus Hale', body: 'Sure, bring your draft on Thursday.', link: '/messages' },
    { type: 'attendance', title: 'Attendance recorded: Molecular Biology', body: 'You were marked present.', link: `/classes/${bio._id}/attendance` },
    { type: 'classwork', title: 'Prof. Marcus Hale posted: Usability Audit of a Mobile App', body: 'Due in 2 days', link: `/classes/${hci._id}/classwork/${hciA1._id}` },
    { type: 'enrollment', title: 'You were added to Introduction to Programming', body: 'CS 101 Section B', link: `/classes/${cs._id}` },
  ];
  for (const n of notifs) await Notification.create({ user: alex._id, class: n.class || bio._id, read: false, ...n });
  await Notification.create({ user: teacher._id, type: 'submission', title: `${alex.name} submitted Cell Signaling Lab Report`, link: `/classes/${bio._id}/classwork/${bioA1._id}/submissions`, class: bio._id, read: false });
  await Notification.create({ user: teacher._id, type: 'comment', title: 'Olivia Martin commented in Molecular Biology', body: 'Is the lab report single-spaced or double-spaced?', link: `/classes/${bio._id}`, class: bio._id, read: false });

  console.log('[seed] rich demo data ready.');
  console.log('  admin:    admin@classroom.local / Admin12345!');
  console.log('  teacher:  teacher@classroom.local / Teacher12345!');
  console.log('  teacher2: marcus.hale@classroom.local / Teacher12345!');
  console.log('  student:  student@classroom.local / Student12345!');
  console.log(`  active classes: ${activeClasses.length}; archived: 1; class join code: ${bio.joinCode}`);
  return { admin, teacher, teacher2, students, klass: bio, classes: activeClasses };
}

if (require.main === module) {
  (async () => { const { connect, disconnect } = require('../db'); await connect(); await seed({ force: true }); await disconnect(); process.exit(0); })().catch(e => { console.error(e); process.exit(1); });
}

module.exports = { seed };
