'use strict';

/* eslint-disable no-console */
/*
 * Classroom Studio — Pakistani demo data seed.
 * Replaces generic demo data with realistic Pakistani students, teachers,
 * schools, classes, classwork, submissions, grades, attendance, messages,
 * notifications, support tickets, rubrics and groups.
 */
const { User, Class, Enrollment, Classwork, Submission, Attendance, Notification, Conversation, Message, Comment, Group, SupportTicket, Rubric, ExtensionRequest } = require('../models');
const { storeUpload } = require('./files');

const PALETTE = ['#0B6E4F', '#B31312', '#10457F', '#7C2D12', '#4C566A', '#1E6F9B', '#6B4A22', '#5B8C5A'];

// ---------- Pakistani name pools ----------
const PAK_TEACHERS = [
  { name: 'Dr. Ayesha Malik', email: 'amalik@lgs.edu.pk', role: 'teacher', school: 'Lahore Grammar School', bio: 'Physics & Chemistry. Lab coordinator. MPhil, Quaid-i-Azam University.' },
  { name: 'Sir Bilal Ahmed', email: 'bahmed@beaconhouse.edu.pk', role: 'teacher', school: 'Beaconhouse School System', bio: 'Mathematics & Additional Mathematics. O/A Levels coordinator.' },
  { name: 'Ms. Fatima Noor', email: 'fnoor@cityschool.edu.pk', role: 'teacher', school: 'The City School', bio: 'English Language & Literature. IGCSE examiner.' },
  { name: 'Prof. Hassan Raza', email: 'hraza@lums.edu.pk', role: 'teacher', school: 'LUMS', bio: 'Computer Science & Software Engineering. Research: HCI & AI.' },
  { name: 'Dr. Sara Qureshi', email: 'squreshi@nust.edu.pk', role: 'teacher', school: 'NUST', bio: 'Biotechnology & Molecular Biology. PhD, University of Cambridge.' },
  { name: 'Sir Imran Chaudhry', email: 'ichaudhry@kgs.edu.pk', role: 'teacher', school: 'Karachi Grammar School', bio: 'Pakistan Studies & History. MA, University of Karachi.' },
  { name: 'Ms. Hiba Sheikh', email: 'hsheikh@convent.edu.pk', role: 'teacher', school: 'Convent of Jesus and Mary', bio: 'Urdu & Islamic Studies. Head of Languages Department.' },
  { name: 'Dr. Omar Butt', email: 'obutt@uet.edu.pk', role: 'teacher', school: 'UET Lahore', bio: 'Electrical Engineering. Circuits & Power Systems.' },
];
const PAK_ADMINS = [
  { name: 'Admin Coordinator', email: 'admin@classroom.pk', role: 'admin', school: 'Classroom Studio Pakistan', bio: 'Platform administrator.' },
];
const PAK_STUDENTS = [
  { name: 'Ahmed Khan', email: 'ahmed.khan@student.pk', role: 'student' },
  { name: 'Ali Raza', email: 'ali.raza@student.pk', role: 'student' },
  { name: 'Hassan Malik', email: 'hassan.malik@student.pk', role: 'student' },
  { name: 'Hussain Sheikh', email: 'hussain.sheikh@student.pk', role: 'student' },
  { name: 'Omar Butt', email: 'omar.butt@student.pk', role: 'student' },
  { name: 'Bilal Qureshi', email: 'bilal.qureshi@student.pk', role: 'student' },
  { name: 'Usman Chaudhry', email: 'usman.chaudhry@student.pk', role: 'student' },
  { name: 'Saad Mirza', email: 'saad.mirza@student.pk', role: 'student' },
  { name: 'Hamza Rajput', email: 'hamza.rajput@student.pk', role: 'student' },
  { name: 'Talha Farooq', email: 'talha.farooq@student.pk', role: 'student' },
  { name: 'Zain Akhtar', email: 'zain.akhtar@student.pk', role: 'student' },
  { name: 'Rayan Siddiqui', email: 'rayan.siddiqui@student.pk', role: 'student' },
  { name: 'Arham Javed', email: 'arham.javed@student.pk', role: 'student' },
  { name: 'Ayan Khalid', email: 'ayan.khalid@student.pk', role: 'student' },
  { name: 'Fatima Noor', email: 'fatima.noor@student.pk', role: 'student' },
  { name: 'Ayesha Siddiqua', email: 'ayesha.siddiqua@student.pk', role: 'student' },
  { name: 'Zara Ahmed', email: 'zara.ahmed@student.pk', role: 'student' },
  { name: 'Maryam Hussain', email: 'maryam.hussain@student.pk', role: 'student' },
  { name: 'Hira Khalid', email: 'hira.khalid@student.pk', role: 'student' },
  { name: 'Amna Malik', email: 'amna.malik@student.pk', role: 'student' },
  { name: 'Sana Tariq', email: 'sana.tariq@student.pk', role: 'student' },
  { name: 'Iman Aslam', email: 'iman.aslam@student.pk', role: 'student' },
  { name: 'Hiba Rehman', email: 'hiba.rehman@student.pk', role: 'student' },
  { name: 'Noor Fatima', email: 'noor.fatima@student.pk', role: 'student' },
  { name: 'Maham Shahid', email: 'maham.shahid@student.pk', role: 'student' },
];

async function makeUser({ name, email, password, role, school, bio = '' }) {
  let user = await User.findOne({ email });
  if (user) return user;
  user = await User.create({ name, email, passwordHash: await User.hashPassword(password), role, school: school || 'Classroom Studio Pakistan', bio, isDemo: true });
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

  // ---------- Users ----------
  const admin = await makeUser({ ...PAK_ADMINS[0], password: 'Admin12345!' });
  const t1 = await makeUser({ ...PAK_TEACHERS[0], password: 'Teacher12345!' });
  const t2 = await makeUser({ ...PAK_TEACHERS[1], password: 'Teacher12345!' });
  const t3 = await makeUser({ ...PAK_TEACHERS[2], password: 'Teacher12345!' });
  const t4 = await makeUser({ ...PAK_TEACHERS[3], password: 'Teacher12345!' });
  const t5 = await makeUser({ ...PAK_TEACHERS[4], password: 'Teacher12345!' });
  const t6 = await makeUser({ ...PAK_TEACHERS[5], password: 'Teacher12345!' });
  const t7 = await makeUser({ ...PAK_TEACHERS[6], password: 'Teacher12345!' });
  const t8 = await makeUser({ ...PAK_TEACHERS[7], password: 'Teacher12345!' });

  const students = await Promise.all(PAK_STUDENTS.map((s, i) => makeUser({ ...s, password: 'Student12345!' })));

  // ---------- Classes (Pakistani schools / colleges / universities) ----------
  const specs = [
    { title: 'Physics 10 — Mechanics', code: 'PHY 10', section: 'Section A', room: 'Lab 1, Block B', joinCode: 'PHY-10A', color: PALETTE[0], owner: t1._id, description: 'Mechanics, motion, forces, and energy for SSC Part 1 (FBISE).', meetingInfo: 'Mon/Wed 8:00-9:15 AM', commentBank: [{ label: 'Good work', text: 'Strong understanding of concepts. Keep it up.' }, { label: 'Show working', text: 'Please show all steps in numerical problems.' }] },
    { title: 'Mathematics O-Level', code: 'MATH 4024', section: 'Section B', room: 'Room 204', joinCode: 'MAT-4024', color: PALETTE[1], owner: t2._id, description: 'Cambridge O-Level Mathematics 4024: algebra, geometry, trigonometry.', meetingInfo: 'Tue/Thu 10:00-11:15 AM' },
    { title: 'English Literature IGCSE', code: 'ENG 0486', section: 'Section A', room: 'Room 112', joinCode: 'ENG-0486', color: PALETTE[2], owner: t3._id, description: 'Cambridge IGCSE English Literature: poetry, prose, drama.', meetingInfo: 'Mon/Wed/Fri 11:30-12:30 PM' },
    { title: 'Computer Science A-Level', code: 'CS 9618', section: 'Section A', room: 'Computer Lab 1', joinCode: 'CS-9618', color: PALETTE[3], owner: t4._id, description: 'Cambridge International AS & A Level Computer Science 9618.', meetingInfo: 'Tue/Thu 2:00-3:30 PM' },
    { title: 'Biotechnology', code: 'BT 301', section: 'Section A', room: 'Lab 3, Life Sciences', joinCode: 'BT-301', color: PALETTE[4], owner: t5._id, description: 'Molecular biology, genetic engineering, and biotech techniques.', meetingInfo: 'Mon/Wed 1:00-2:30 PM' },
    { title: 'Pakistan Studies', code: 'PKS 2059', section: 'Section C', room: 'Room 310', joinCode: 'PKS-2059', color: PALETTE[5], owner: t6._id, description: 'History, culture, geography, and politics of Pakistan.', meetingInfo: 'Mon/Wed 9:00-10:00 AM' },
    { title: 'Urdu & Islamic Studies', code: 'URD 301', section: 'Section A', room: 'Room 215', joinCode: 'URD-301', color: PALETTE[6], owner: t7._id, description: 'Urdu language, literature, and Islamic studies.', meetingInfo: 'Tue/Thu 12:00-1:15 PM' },
    { title: 'Electrical Engineering — Circuits', code: 'EE 202', section: 'Section A', room: 'Lab 4, Engineering Block', joinCode: 'EE-202', color: PALETTE[7], owner: t8._id, description: 'Electric circuits, network analysis, and introductory electronics.', meetingInfo: 'Fri 1:00-4:00 PM' },
  ];

  const activeClasses = [];
  for (const s of specs) {
    const klass = await makeClass(s);
    activeClasses.push(klass);
    for (const st of students) await enroll(klass, st);
  }
  // co-teachers
  await enroll(activeClasses[0], t2, 'teacher');
  await enroll(activeClasses[3], t4, 'teacher');

  const archived = await makeClass({ title: 'Chemistry 9 (2024 Batch)', code: 'CHM 9', section: 'Section A', room: 'Lab 2', joinCode: 'CHM-9', color: PALETTE[1], owner: t1._id, archived: true, description: 'Previous academic year — archived.', meetingInfo: 'Tue/Thu 8:00-9:15 AM' });
  for (const st of students.slice(0, 10)) await enroll(archived, st);

  const [phy, math, eng, cs, biotech, pks, urdu, ee] = activeClasses;

  // ---------- Groups ----------
  try {
    await Group.create({ class: phy._id, name: 'Lab Group A', createdBy: t1._id, members: [students[0]._id, students[1]._id, students[2]._id, students[3]._id] });
    await Group.create({ class: phy._id, name: 'Lab Group B', createdBy: t1._id, members: [students[4]._id, students[5]._id, students[6]._id, students[7]._id] });
    await Group.create({ class: cs._id, name: 'Project Team Alpha', createdBy: t4._id, members: [students[8]._id, students[9]._id, students[10]._id, students[11]._id] });
    await Group.create({ class: cs._id, name: 'Project Team Beta', createdBy: t4._id, members: [students[12]._id, students[13]._id, students[14]._id, students[15]._id] });
  } catch (e) { console.warn('[seed] groups skipped:', e.message); }

  // ---------- Classwork across all classes ----------
  const materialRef = { kind: 'link', name: 'FBISE Physics Syllabus', url: 'https://www.fbise.edu.pk/syllabus', mimeType: 'text/uri-list', size: 0 };
  try {
    const up = await storeUpload({ buffer: Buffer.from('Class Rules\n1. Arrive on time\n2. Bring lab notebook\n3. Safety first\n', 'utf8'), filename: 'class-rules.txt', mimeType: 'text/plain', uploader: t1._id, classId: phy._id, context: 'material' });
    materialRef = { upload: up._id, name: up.filename, mimeType: up.mimeType, size: up.size, kind: 'file', url: '' };
  } catch (e) { /* gridfs fallback */ }

  const mk = (klass, data) => Classwork.create({ class: klass._id, createdBy: data.createdBy || t1._id, ...data });

  // ---- PHYSICS ----
  const phyA1 = await mk(phy, { type: 'assignment', title: 'Newton\'s Laws Problem Set', description: 'Solve problems 1-15 on Newton\'s laws of motion. Show all free-body diagrams.', topic: 'Chapter 3: Dynamics', dueAt: new Date(Date.now() + 2 * 86400 * 1000), pointsPossible: 50, state: 'published', materials: [materialRef], gradingCategory: 'Classwork' });
  const phyA2 = await mk(phy, { type: 'assignment', title: 'Lab Report: Verification of Ohm\'s Law', description: 'Write up the Ohm\'s law experiment with graph and conclusion.', topic: 'Lab Work', dueAt: new Date(Date.now() + 5 * 86400 * 1000), pointsPossible: 30, state: 'published', gradingCategory: 'Labs' });
  const phyA3 = await mk(phy, { type: 'assignment', title: 'Work, Energy & Power Worksheet', description: 'Complete the worksheet on kinetic/potential energy and power.', topic: 'Chapter 5: Work & Energy', dueAt: new Date(Date.now() - 1 * 86400 * 1000), pointsPossible: 25, state: 'published', gradingCategory: 'Homework' });
  await mk(phy, { type: 'material', title: 'Lecture Slides: Kinematics', description: 'Review before next class.', topic: 'Chapter 2: Kinematics', state: 'published', materials: [materialRef] });
  await mk(phy, { type: 'material', title: 'Lab Safety Manual', description: 'Read before lab sessions.', topic: 'Lab', state: 'published' });
  await mk(phy, { type: 'announcement', title: 'Class test moved to Monday', description: 'The unit test is shifted to Monday 9 AM. Revise chapters 2-4.', topic: 'Announcements', state: 'published' });
  await mk(phy, { type: 'quiz', title: 'Kinematics Knowledge Check', topic: 'Chapter 2', pointsPossible: 10, state: 'published', quiz: { shuffleOptions: true, timeLimitMinutes: 15, questions: [
    { prompt: 'What is the SI unit of velocity?', type: 'multiple_choice', points: 2, options: [{ text: 'm/s', correct: true }, { text: 'km/h', correct: false }, { text: 'm/s²', correct: false }] },
    { prompt: 'Acceleration is the rate of change of velocity.', type: 'true_false', points: 2, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
    { prompt: 'Define displacement.', type: 'short_answer', points: 3, acceptedAnswers: ['shortest distance', 'change in position', 'vector quantity'] },
  ] } });
  await mk(phy, { type: 'question', title: 'Discussion: Why is friction important in daily life?', description: 'Give one example from your daily routine.', topic: 'Chapter 4: Forces', state: 'published', pointsPossible: 10, dueAt: new Date(Date.now() + 3 * 86400 * 1000) });
  await mk(phy, { type: 'assignment', title: 'Midterm Revision (Draft)', description: 'Draft revision sheet — not visible yet.', topic: 'Exam Prep', dueAt: new Date(Date.now() + 14 * 86400 * 1000), pointsPossible: 0, state: 'draft' });

  // ---- MATH ----
  const mathA1 = await mk(math, { type: 'assignment', title: 'Quadratic Equations Exercise', description: 'Solve Exercise 1.1: quadratic equations by factorization and formula.', topic: 'Algebra', dueAt: new Date(Date.now() + 3 * 86400 * 1000), pointsPossible: 40, state: 'published', gradingCategory: 'Classwork' });
  const mathA2 = await mk(math, { type: 'assignment', title: 'Trigonometry Problems', description: 'Problems on sin, cos, tan and identities.', topic: 'Trigonometry', dueAt: new Date(Date.now() - 2 * 86400 * 1000), pointsPossible: 35, state: 'published', gradingCategory: 'Homework' });
  await mk(math, { type: 'material', title: 'Formula Sheet', description: 'Key formulas for O-Level.', topic: 'Resources', state: 'published' });
  await mk(math, { type: 'quiz', title: 'Algebra Quick Check', topic: 'Algebra', pointsPossible: 10, state: 'published', quiz: { timeLimitMinutes: 10, questions: [
    { prompt: 'x² - 5x + 6 = 0 has roots:', type: 'multiple_choice', points: 5, options: [{ text: '2, 3', correct: true }, { text: '-2, -3', correct: false }, { text: '1, 6', correct: false }] },
    { prompt: 'The discriminant determines nature of roots.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
  ] } });

  // ---- ENGLISH ----
  const engA1 = await mk(eng, { type: 'assignment', title: 'Descriptive Essay: My City', description: 'Write a 500-word descriptive essay on your city.', topic: 'Essay Writing', dueAt: new Date(Date.now() + 4 * 86400 * 1000), pointsPossible: 60, state: 'published' });
  await mk(eng, { type: 'material', title: 'Poetry Anthology', description: 'Selected poems for IGCSE.', topic: 'Poetry', state: 'published' });
  await mk(eng, { type: 'question', title: 'Which novel should we read next?', description: 'Vote for the class novel.', topic: 'Reading', state: 'published', dueAt: new Date(Date.now() + 2 * 86400 * 1000) });

  // ---- COMPUTER SCIENCE ----
  const csA1 = await mk(cs, { type: 'assignment', title: 'Python Basics: Variables & Loops', description: 'Complete coding exercises in the notebook.', topic: 'Week 1', dueAt: new Date(Date.now() + 2 * 86400 * 1000), pointsPossible: 30, state: 'published' });
  const csA2 = await mk(cs, { type: 'assignment', title: 'Functions Practice', description: 'Write 5 functions as specified.', topic: 'Week 2', dueAt: new Date(Date.now() + 7 * 86400 * 1000), pointsPossible: 40, state: 'published' });
  await mk(cs, { type: 'material', title: 'Python Setup Guide', description: 'Install Python 3 and VS Code.', topic: 'Resources', state: 'published', materials: [{ kind: 'link', name: 'Python downloads', url: 'https://www.python.org/downloads/', mimeType: 'text/uri-list', size: 0 }] });
  await mk(cs, { type: 'quiz', title: 'Python Syntax Check', topic: 'Week 1', pointsPossible: 10, state: 'published', quiz: { shuffleOptions: true, timeLimitMinutes: 8, questions: [
    { prompt: 'Which keyword defines a function in Python?', type: 'multiple_choice', points: 5, options: [{ text: 'func', correct: false }, { text: 'def', correct: true }, { text: 'function', correct: false }] },
    { prompt: 'Python uses indentation to define blocks.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
  ] } });

  // ---- BIOTECH ----
  await mk(biotech, { type: 'assignment', title: 'DNA Extraction Lab Report', description: 'Report on DNA extraction from fruit.', topic: 'Molecular Biology', dueAt: new Date(Date.now() + 3 * 86400 * 1000), pointsPossible: 50, state: 'published' });
  await mk(biotech, { type: 'material', title: 'PCR Protocol', description: 'Standard PCR procedure.', topic: 'Techniques', state: 'published' });

  // ---- PAKISTAN STUDIES ----
  await mk(pks, { type: 'assignment', title: 'Lahore Resolution Presentation', description: 'Prepare a 5-slide presentation on the Lahore Resolution 1940.', topic: 'Freedom Movement', dueAt: new Date(Date.now() + 5 * 86400 * 1000), pointsPossible: 40, state: 'published' });
  await mk(pks, { type: 'material', title: 'Map of Pakistan', description: 'Provinces and territories.', topic: 'Geography', state: 'published' });

  // ---- URDU ----
  await mk(urdu, { type: 'assignment', title: 'Urdu Essay: Mehmood-ul-Hassan', description: 'Write an essay on the life and services of Allama Iqbal.', topic: 'Allama Iqbal', dueAt: new Date(Date.now() + 6 * 86400 * 1000), pointsPossible: 50, state: 'published' });
  await mk(urdu, { type: 'material', title: 'Iqbal Poetry Selection', description: 'Bang-e-Dra selected poems.', topic: 'Poetry', state: 'published' });

  // ---- EE ----
  await mk(ee, { type: 'assignment', title: 'Ohm\'s Law Circuit Analysis', description: 'Analyze series-parallel circuits.', topic: 'DC Circuits', dueAt: new Date(Date.now() + 4 * 86400 * 1000), pointsPossible: 45, state: 'published' });

  // ---------- Rubrics ----------
  try {
    await Rubric.create({ name: 'Lab Report Rubric', owner: t1._id, class: phy._id, scored: true, criteria: [
      { title: 'Objective', description: 'Clear statement of purpose', maxPoints: 10, levels: [{ name: 'Excellent', points: 10, description: 'Clear and complete' }, { name: 'Good', points: 7, description: 'Mostly clear' }, { name: 'Needs Improvement', points: 4, description: 'Unclear' }] },
      { title: 'Method', description: 'Procedural steps', maxPoints: 15, levels: [{ name: 'Excellent', points: 15, description: 'Detailed and accurate' }, { name: 'Good', points: 11, description: 'Adequate' }, { name: 'Needs Improvement', points: 6, description: 'Incomplete' }] },
    ] });
    await Rubric.create({ name: 'Essay Rubric', owner: t3._id, class: eng._id, scored: true, criteria: [
      { title: 'Content', description: 'Relevance and depth', maxPoints: 25, levels: [{ name: 'Excellent', points: 25, description: 'Rich content' }, { name: 'Good', points: 18, description: 'Adequate' }, { name: 'Needs Improvement', points: 10, description: 'Thin' }] },
      { title: 'Language', description: 'Grammar and vocabulary', maxPoints: 15, levels: [{ name: 'Excellent', points: 15, description: 'Flawless' }, { name: 'Good', points: 11, description: 'Minor errors' }, { name: 'Needs Improvement', points: 6, description: 'Many errors' }] },
    ] });
  } catch (e) { console.warn('[seed] rubrics skipped:', e.message); }

  // ---------- Submissions ----------
  const grade = (pts, possible, feedback) => ({ points: pts, pointsPossible: possible, feedback, gradedAt: new Date(), returnedAt: new Date() });
  const stanLate = (d) => new Date(Date.now() - d * 86400 * 1000);
  for (let i = 0; i < students.length; i++) {
    const st = students[i];
    // Physics A1
    if (i < 10) {
      await Submission.create({ classwork: phyA1._id, class: phy._id, student: st._id, text: `Newton's laws solutions by ${st.name}.`, status: i < 7 ? 'returned' : 'submitted', submittedAt: stanLate(i + 1), late: i === 6, grade: i < 7 ? grade(38 + i * 2, 50, i % 2 ? 'Good diagrams.' : 'Clear working.') : undefined });
    }
    // Physics A3 (past due)
    if (i < 9) {
      await Submission.create({ classwork: phyA3._id, class: phy._id, student: st._id, text: `Work-energy worksheet by ${st.name}.`, status: 'returned', submittedAt: stanLate(3), late: i > 5, grade: grade(18 + (i % 7), 25, 'Well done.') });
    }
    // Math A1
    if (i < 9) {
      await Submission.create({ classwork: mathA1._id, class: math._id, student: st._id, text: `Quadratic equations by ${st.name}.`, status: i < 6 ? 'returned' : 'submitted', submittedAt: stanLate(2), grade: i < 6 ? grade(30 + i * 2, 40, 'Correct factorization.') : undefined });
    }
    // English A1
    if (i < 8) {
      await Submission.create({ classwork: engA1._id, class: eng._id, student: st._id, text: `Descriptive essay by ${st.name}.`, status: 'submitted', submittedAt: stanLate(4) });
    }
    // CS A1
    if (i < 10) {
      await Submission.create({ classwork: csA1._id, class: cs._id, student: st._id, text: `Python exercises by ${st.name}.`, status: i < 8 ? 'returned' : 'submitted', submittedAt: stanLate(6), grade: i < 8 ? grade(22 + (i % 6), 30, 'Runs correctly.') : undefined });
    }
    // Pakistan Studies
    if (i < 7) {
      await Submission.create({ classwork: await Classwork.findOne({ class: pks._id, title: 'Lahore Resolution Presentation' }).then(c => c._id), class: pks._id, student: st._id, text: `Presentation notes by ${st.name}.`, status: 'submitted', submittedAt: stanLate(5) });
    }
    // Urdu
    if (i < 6) {
      await Submission.create({ classwork: await Classwork.findOne({ class: urdu._id, title: 'Urdu Essay: Mehmood-ul-Hassan' }).then(c => c._id), class: urdu._id, student: st._id, text: `Urdu essay by ${st.name}.`, status: 'submitted', submittedAt: stanLate(7) });
    }
  }

  // Extension requests: one pending, one approved (extends that student's due date).
  try {
    await ExtensionRequest.create({ classwork: phyA2._id, class: phy._id, student: students[4]._id, reason: 'Family emergency - need two more days.' });
    await ExtensionRequest.create({ classwork: phyA1._id, class: phy._id, student: students[0]._id, reason: 'Medical appointment.', status: 'approved', extendedDueAt: new Date(Date.now() + 9 * 864e5), decidedBy: t1._id, decidedAt: new Date() });
  } catch (e) { console.warn('[seed] extensions skipped:', e.message); }

  // ---------- Attendance ----------
  const today = new Date();
  const dayUTC = (offset) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset));
  for (const klass of [phy, math, eng, cs, biotech, pks, urdu, ee]) {
    for (let d = -6; d <= 0; d++) {
      const records = students.map((st, i) => ({ student: st._id, status: (i + Math.abs(d)) % 8 === 0 ? 'absent' : (i + Math.abs(d)) % 6 === 0 ? 'tardy' : 'present' }));
      try { await Attendance.create({ class: klass._id, sessionDate: dayUTC(d), sessionLabel: `Session ${d}`, takenBy: klass.owner, records }); } catch (e) { /* unique per day */ }
    }
  }

  // ---------- Stream comments ----------
  try {
    await Comment.create({ class: phy._id, scope: 'class', author: t1._id, body: 'Welcome to Physics 10! Please read the lab safety manual before our first lab session.' });
    await Comment.create({ class: phy._id, scope: 'class', author: t1._id, body: 'Reminder: Newton\'s Laws problem set is due day after tomorrow.' });
    await Comment.create({ class: phy._id, scope: 'class', author: students[0]._id, body: 'Sir, can we use calculators in the quiz?' });
    await Comment.create({ class: cs._id, scope: 'class', author: t4._id, body: 'Welcome to Computer Science A-Level. Python setup guide is posted.' });
    await Comment.create({ class: pks._id, scope: 'class', author: t6._id, body: 'Pakistan Studies — Lahore Resolution presentation topics assigned.' });
    await Comment.create({ class: urdu._id, scope: 'class', author: t7._id, body: 'Urdu essay on Allama Iqbal due next week.' });
  } catch (e) { console.warn('[seed] comments skipped:', e.message); }

  // ---------- Conversations / Messages ----------
  try {
    const conv1 = await Conversation.create({ participants: [t1._id, students[0]._id].sort(), class: phy._id, title: 'Physics 10', lastMessageAt: new Date(), lastMessagePreview: 'Good luck with the lab report!' });
    await Message.create({ conversation: conv1._id, sender: t1._id, body: 'Ahmed, good luck with the lab report. Submit before Friday.', readBy: [t1._id] });
    await Message.create({ conversation: conv1._id, sender: students[0]._id, body: 'Thank you Sir! I will submit it on time.', readBy: [students[0]._id] });
    const conv2 = await Conversation.create({ participants: [t4._id, students[8]._id].sort(), class: cs._id, title: 'CS Project', lastMessageAt: new Date(), lastMessagePreview: 'Bring your draft on Thursday.' });
    await Message.create({ conversation: conv2._id, sender: students[8]._id, body: 'Sir, can I get feedback on my Python project?', readBy: [students[8]._id] });
    await Message.create({ conversation: conv2._id, sender: t4._id, body: 'Sure, bring your draft on Thursday.', readBy: [t4._id] });
  } catch (e) { console.warn('[seed] messages skipped:', e.message); }

  // ---------- Notifications ----------
  const notifs = [
    { user: students[0]._id, class: phy._id, type: 'classwork', title: 'Dr. Ayesha Malik posted: Newton\'s Laws Problem Set', body: 'Due in 2 days', link: `/classes/${phy._id}/classwork/${phyA1._id}` },
    { user: students[0]._id, class: phy._id, type: 'quiz', title: 'New quiz: Kinematics Knowledge Check', body: 'PHY 10 — 15 min', link: `/classes/${phy._id}` },
    { user: students[0]._id, class: phy._id, type: 'grade', title: 'Graded: Work, Energy & Power Worksheet', body: '21/25 — Well done.', link: `/classes/${phy._id}/classwork/${phyA3._id}` },
    { user: students[0]._id, class: phy._id, type: 'comment', title: 'Dr. Ayesha Malik commented in Physics 10', body: 'Reminder: problem set is due soon.', link: `/classes/${phy._id}` },
    { user: students[0]._id, class: cs._id, type: 'message', title: 'New message from Prof. Hassan Raza', body: 'Sure, bring your draft on Thursday.', link: '/messages' },
    { user: students[0]._id, class: phy._id, type: 'attendance', title: 'Attendance recorded: Physics 10', body: 'You were marked present.', link: `/classes/${phy._id}/attendance` },
    { user: t1._id, class: phy._id, type: 'submission', title: `${students[0].name} submitted Newton\'s Laws Problem Set`, link: `/classes/${phy._id}/classwork/${phyA1._id}/submissions` },
    { user: admin._id, type: 'support', title: 'New support ticket: Login issue', link: '/admin/support' },
  ];
  for (const n of notifs) await Notification.create({ ...n, read: false });

  // ---------- Support Tickets ----------
  try {
    await SupportTicket.create({ user: students[2]._id, name: students[2].name, email: students[2].email, role: 'student', category: 'account', subject: 'Cannot log in to my account', message: 'I am unable to access my account since yesterday. Password reset email not received.', status: 'open' });
    await SupportTicket.create({ user: students[5]._id, name: students[5].name, email: students[5].email, role: 'student', category: 'class', subject: 'Not enrolled in Physics 10', message: 'I joined with code PHY-10A but do not see the class in my dashboard.', status: 'open' });
    await SupportTicket.create({ user: students[7]._id, name: students[7].name, email: students[7].email, role: 'student', category: 'bug', subject: 'File upload fails', message: 'When I attach a PDF to my submission, the upload gets stuck at 100%.', status: 'resolved', reply: 'Please try clearing your browser cache or use a smaller file.', repliedBy: admin._id, repliedAt: new Date(), resolvedAt: new Date() });
    await SupportTicket.create({ user: students[1]._id, name: students[1].name, email: students[1].email, role: 'student', category: 'question', subject: 'Grading scale query', message: 'How is the final grade calculated for Mathematics O-Level?', status: 'open' });
  } catch (e) { console.warn('[seed] support tickets skipped:', e.message); }

  console.log('[seed] Pakistani demo data ready.');
  console.log('  admin:    admin@classroom.pk / Admin12345!');
  console.log('  teacher:  amalik@lgs.edu.pk / Teacher12345!');
  console.log('  teacher2: bahmed@beaconhouse.edu.pk / Teacher12345!');
  console.log('  student:  ahmed.khan@student.pk / Student12345!');
  console.log(`  classes: ${activeClasses.length} active; 1 archived; ${students.length} students; 8 teachers`);
  return { admin, teachers: [t1, t2, t3, t4, t5, t6, t7, t8], students, classes: activeClasses };
}

if (require.main === module) {
  (async () => { const { connect, disconnect } = require('../db'); await connect(); await seed({ force: true }); await disconnect(); process.exit(0); })().catch(e => { console.error(e); process.exit(1); });
}

module.exports = { seed };