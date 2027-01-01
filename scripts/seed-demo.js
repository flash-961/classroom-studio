#!/usr/bin/env node
'use strict';

/*
 * Classroom Studio — realistic demo-data seeder (runs over the live HTTP API).
 *
 * What it does
 * ------------
 *  1. Logs in as the workspace admin and the seeded demo teachers/students.
 *  2. PERMANENTLY deletes every class (active, archived and trashed). The
 *     server's permanent-delete cascade removes enrollments, classwork,
 *     submissions, files, attendance, comments, groups and extension requests.
 *     User accounts and their credentials are NEVER deleted or modified.
 *  3. Clears old notifications for the main demo accounts.
 *  4. Recreates a coherent, realistic Pakistani-school dataset across EVERY
 *     feature: classes, topics, assignments, materials/files, quizzes with
 *     per-student attempts, submissions, grades/feedback, missing/excused
 *     work, attendance sessions, stream comments, groups, DMs/group chat,
 *     extension requests and support tickets.
 *  5. Verifies the main read endpoints and prints a summary.
 *
 * Usage
 * -----
 *   node scripts/seed-demo.js
 *   BASE_URL=http://localhost:4000 node scripts/seed-demo.js
 *
 * Environment overrides:
 *   BASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, TEACHER_PASSWORD, STUDENT_PASSWORD
 *
 * The script is safe to re-run: every run wipes class-scoped demo data first.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = (process.env.BASE_URL || 'https://classroom-studio-k64k.onrender.com').replace(/\/$/, '');
const API = BASE + '/api';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@classroom.pk';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin12345!';
const TEACHER_PASSWORD = process.env.TEACHER_PASSWORD || 'Teacher12345!';
const STUDENT_PASSWORD = process.env.STUDENT_PASSWORD || 'Student12345!';

const TOKEN_CACHE = path.join(os.tmpdir(), 'classroom-studio-seed-tokens.json');
const REPORT_PATH = path.join(os.tmpdir(), 'classroom-studio-seed-report.json');

const log = (...a) => console.log('[seed]', ...a);
const warn = (...a) => console.warn('[seed][warn]', ...a);

// ---------------------------------------------------------------- HTTP client
class ApiError extends Error {
  constructor(method, url, status, body) {
    super(`${method} ${url} -> ${status}: ${typeof body === 'string' ? body.slice(0, 300) : JSON.stringify(body).slice(0, 300)}`);
    this.status = status;
    this.body = body;
  }
}

async function api(method, urlPath, opts = {}) {
  const url = /^https?:\/\//.test(urlPath) ? urlPath : API + urlPath;
  const headers = {};
  if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
  let body;
  if (opts.form) {
    body = opts.form; // FormData: fetch sets the multipart boundary itself
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout || 90000);
    try {
      const res = await fetch(url, { method, headers, body, signal: ctrl.signal });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch { json = text; }
      if (res.ok) return json;
      if (res.status === 429 || res.status >= 500) {
        lastErr = new ApiError(method, url, res.status, json);
        const wait = Math.min(15000, 1500 * attempt * attempt);
        warn(`retry ${attempt}/4 after ${res.status} in ${wait}ms`);
        await new Promise(r => setTimeout(r, wait));
        continue;
      }
      throw new ApiError(method, url, res.status, json);
    } catch (e) {
      if (e instanceof ApiError) throw e;
      lastErr = e;
      const wait = Math.min(12000, 1200 * attempt * attempt);
      warn(`network retry ${attempt}/4 (${e.message}) in ${wait}ms`);
      await new Promise(r => setTimeout(r, wait));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('request failed');
}

const get = (p, token) => api('GET', p, { token });
const post = (p, body, token) => api('POST', p, { body, token });
const patch = (p, body, token) => api('PATCH', p, { body, token });
const del = (p, token) => api('DELETE', p, { token });

async function pool(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length || 1) }, async () => {
    while (next < items.length) {
      const i = next++;
      try { results[i] = await worker(items[i], i); }
      catch (e) { results[i] = { __error: e.message }; warn('item failed:', e.message.slice(0, 220)); }
    }
  });
  await Promise.all(runners);
  return results;
}

// ---------------------------------------------------------------- Auth tokens
let tokenCache = {};
try { tokenCache = JSON.parse(fs.readFileSync(TOKEN_CACHE, 'utf8')); } catch { /* first run */ }
function saveCache() { try { fs.writeFileSync(TOKEN_CACHE, JSON.stringify(tokenCache, null, 1)); } catch { /* ignore */ } }

async function login(email, password) {
  const key = BASE + '|' + email.toLowerCase();
  if (tokenCache[key]) {
    try {
      const me = await get('/auth/me', tokenCache[key]);
      if (me && me.user && me.user._id) return { token: tokenCache[key], user: me.user };
    } catch { /* cached token expired */ }
  }
  const r = await post('/auth/login', { email, password });
  tokenCache[key] = r.token;
  saveCache();
  return { token: r.token, user: r.user };
}

// ---------------------------------------------------------------- Content data
const DAY = 864e5;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString();

const FEEDBACK = [
  'Excellent work - clear reasoning and neat presentation.',
  'Good effort. Show all working in numerical problems next time.',
  'Strong conceptual understanding. Keep it up.',
  'Well structured answers. Revise the formula for chapter 4.',
  'Correct results, but add proper units and diagrams.',
  'Very good. A little more explanation would improve it.',
  'Satisfactory. Please revise the topics marked in red.',
  'Outstanding detail and examples. Keep this standard.',
  'Good, but some steps are missing. See the posted solution.',
  'Nice improvement from the last assignment.',
];

const SUBMISSION_NOTES = [
  'All questions attempted. Please find my work below.',
  'Completed the exercises and attached the worksheet.',
  'Solved with diagrams and step-by-step working.',
  'Submitted before the deadline. Kindly review.',
  'I have also added the extra practice problem.',
  'Lab observations and calculations are included.',
];

const TEACHER_EMAILS = {
  phy: 'amalik@lgs.edu.pk',
  math: 'bahmed@beaconhouse.edu.pk',
  eng: 'fnoor@cityschool.edu.pk',
  cs: 'hraza@lums.edu.pk',
  bio: 'squreshi@nust.edu.pk',
  pks: 'ichaudhry@kgs.edu.pk',
};

const BLUEPRINTS = [
  {
    key: 'phy', title: 'Physics 10 - Mechanics', code: 'PHY 10', section: 'Section A', room: 'Lab 1, Block B',
    color: '#0B6E4F', meeting: 'Mon/Wed 8:00-9:15 AM', folder: 'SSC Sciences', teacher: TEACHER_EMAILS.phy,
    topics: ['Chapter 2: Kinematics', 'Chapter 3: Dynamics', 'Chapter 4: Forces', 'Chapter 5: Work & Energy', 'Lab Work'],
    assignments: [
      { title: "Newton's Laws Problem Set", topic: 'Chapter 3: Dynamics', points: 50, due: 5, submit: 10, grade: 8, file: true,
        desc: 'Solve problems 1-15 on Newton\'s laws of motion. Draw free-body diagrams for every numerical.' },
      { title: 'Work, Energy & Power Worksheet', topic: 'Chapter 5: Work & Energy', points: 25, due: 2, submit: 8, grade: 6,
        desc: 'Complete the worksheet on kinetic energy, potential energy and power.' },
      { title: "Lab Report: Verification of Ohm's Law", topic: 'Lab Work', points: 30, due: 8, submit: 6, grade: 5,
        desc: 'Write the Ohm\'s law experiment report with circuit diagram, observation table and graph.' },
      { title: 'Kinematics Numerical Practice', topic: 'Chapter 2: Kinematics', points: 40, due: -5, pastAll: 33, vary: 7,
        desc: 'Practice problems on equations of motion, velocity-time graphs and acceleration.' },
      { title: 'Motion Graphs Assignment', topic: 'Chapter 2: Kinematics', points: 20, due: -2, missing: true, excuse: 2,
        desc: 'Interpret distance-time and speed-time graphs from the worksheet.' },
    ],
    quiz: {
      title: 'Kinematics Knowledge Check', topic: 'Chapter 2: Kinematics', minutes: 15, attempts: 8,
      questions: [
        { prompt: 'What is the SI unit of velocity?', type: 'multiple_choice', points: 5, options: [{ text: 'm/s', correct: true }, { text: 'km/h', correct: false }, { text: 'm/s²', correct: false }, { text: 'N', correct: false }] },
        { prompt: 'Acceleration is the rate of change of velocity.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
        { prompt: 'Which quantity is a vector?', type: 'multiple_choice', points: 5, options: [{ text: 'Speed', correct: false }, { text: 'Mass', correct: false }, { text: 'Force', correct: true }, { text: 'Temperature', correct: false }] },
      ],
    },
    links: [
      { name: 'FBISE Physics 10 Syllabus', url: 'https://www.fbise.edu.pk/' },
      { name: 'Khan Academy - Physics', url: 'https://www.khanacademy.org/science/physics' },
    ],
    fileMaterial: { name: 'Lab-Safety-Manual.txt', text: 'Physics Lab Safety Manual\n1. Arrive on time and follow instructions.\n2. Wear safety goggles during experiments.\n3. Handle electrical equipment with dry hands.\n4. Report broken equipment immediately.\n5. Leave the lab clean and organized.\n' },
    announcement: { title: 'Unit test moved to Monday 9 AM', body: 'The unit test on Chapters 2-4 is shifted to Monday 9:00 AM in Lab 1. Revise all numericals and definitions.' },
    question: { title: 'Why is friction important in daily life?', body: 'Give one example from your daily routine where friction helps or causes a problem.' },
    comments: [
      { who: 'teacher', body: 'Welcome to Physics 10! Read the lab safety manual before our first lab session.' },
      { who: 0, body: 'Sir, can we use calculators in the weekly quiz?' },
      { who: 'teacher', body: 'Yes, basic scientific calculators are allowed. Phones are not.' },
    ],
    groups: ['Lab Group A', 'Lab Group B'],
    messages: [
      { student: 0, lines: [['teacher', 'Ahmed, good luck with the Newton laws problem set. Show all free-body diagrams.'], ['student', 'Thank you Sir! I have completed the numericals and will submit before Friday.'], ['teacher', 'Excellent. Let me know if the tension problem needs help.']] },
      { student: 2, lines: [['student', 'Sir, my Ohm law graph is not a straight line. What could be wrong?'], ['teacher', 'Check the ammeter reading and make sure the resistor did not heat up. Re-take the readings.']] },
    ],
    groupChat: { name: 'Physics 10 Study Group', students: [0, 1, 2, 3], lines: [['teacher', 'Please share your lab report drafts in this group for peer review.'], [0, 'I will upload mine tonight.'], [2, 'Same here. The graph part is tricky.']] },
  },

  {
    key: 'math', title: 'Mathematics O-Level', code: 'MATH 4024', section: 'Section B', room: 'Room 204',
    color: '#B31312', meeting: 'Tue/Thu 10:00-11:15 AM', folder: 'O-Level', teacher: TEACHER_EMAILS.math,
    topics: ['Algebra', 'Trigonometry', 'Geometry', 'Statistics'],
    assignments: [
      { title: 'Quadratic Equations Exercise', topic: 'Algebra', points: 40, due: 4, submit: 10, grade: 8,
        desc: 'Solve Exercise 1.1: quadratic equations by factorization and quadratic formula.' },
      { title: 'Trigonometry Problems', topic: 'Trigonometry', points: 35, due: 6, submit: 8, grade: 6,
        desc: 'Problems on sin, cos, tan, identities and right-angled triangles.' },
      { title: 'Geometry: Circles Theorems', topic: 'Geometry', points: 30, due: 9, submit: 6, grade: 5,
        desc: 'Prove and apply the circle theorems from chapter 12.' },
      { title: 'Algebra Mock Test', topic: 'Algebra', points: 50, due: -6, pastAll: 38, vary: 7,
        desc: 'Timed mock covering factorization, indices and simultaneous equations.' },
      { title: 'Geometry Proofs Worksheet', topic: 'Geometry', points: 25, due: -1, missing: true, excuse: 1,
        desc: 'Write formal proofs for the given congruent triangles.' },
    ],
    quiz: {
      title: 'Algebra Quick Check', topic: 'Algebra', minutes: 10, attempts: 8,
      questions: [
        { prompt: 'The roots of x^2 - 5x + 6 = 0 are:', type: 'multiple_choice', points: 5, options: [{ text: '2 and 3', correct: true }, { text: '-2 and -3', correct: false }, { text: '1 and 6', correct: false }, { text: '0 and 5', correct: false }] },
        { prompt: 'The discriminant determines the nature of the roots.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
        { prompt: 'Factor of x^2 - 9 is:', type: 'multiple_choice', points: 5, options: [{ text: '(x - 3)(x + 3)', correct: true }, { text: '(x - 9)(x + 1)', correct: false }, { text: '(x - 3)^2', correct: false }, { text: 'x(x - 9)', correct: false }] },
      ],
    },
    links: [
      { name: 'Cambridge O-Level Mathematics 4024', url: 'https://www.cambridgeinternational.org/' },
      { name: 'Desmos Graphing Calculator', url: 'https://www.desmos.com/calculator' },
    ],
    fileMaterial: { name: 'Formula-Sheet.txt', text: 'O-Level Mathematics Formula Sheet\n- Quadratic formula: x = (-b +/- sqrt(b^2 - 4ac)) / 2a\n- sin^2 A + cos^2 A = 1\n- Area of circle = pi r^2\n- Volume of sphere = 4/3 pi r^3\n' },
    announcement: { title: 'Calculator policy for the mock', body: 'Only non-programmable scientific calculators are allowed in the mock test. Bring your own; borrowing will not be possible.' },
    question: { title: 'Which theorem do you find most useful?', body: 'Name one theorem or formula and give a real-life use of it.' },
    comments: [
      { who: 'teacher', body: 'Formula sheet is posted in Materials. Download and print it for class.' },
      { who: 1, body: 'Sir, will the trigonometry assignment include bearings?' },
      { who: 'teacher', body: 'Yes, one bearings question is included.' },
    ],
    groups: ['Study Circle A', 'Study Circle B'],
    messages: [
      { student: 1, lines: [['student', 'Sir, I did not understand the discriminant question.'], ['teacher', 'The sign of b^2 - 4ac tells you the roots: positive means two real, zero means equal, negative means complex.']] },
    ],
    groupChat: { name: 'Math Practice Group', students: [1, 4, 5, 6], lines: [['teacher', 'Daily practice problems will be shared here.'], [4, 'Thank you Sir!'], [5, 'Can we discuss the circle theorem proof?']] },
  },

  {
    key: 'eng', title: 'English Literature IGCSE', code: 'ENG 0486', section: 'Section A', room: 'Room 112',
    color: '#10457F', meeting: 'Mon/Wed/Fri 11:30-12:30 PM', folder: 'O-Level', teacher: TEACHER_EMAILS.eng,
    topics: ['Poetry', 'Prose', 'Drama', 'Writing'],
    assignments: [
      { title: 'Descriptive Essay: My City', topic: 'Essay Writing', points: 60, due: 5, submit: 9, grade: 7, file: true,
        desc: 'Write a 500-word descriptive essay about Lahore using sensory imagery.' },
      { title: 'Poetry Analysis: The Road Not Taken', topic: 'Poetry', points: 40, due: 9, submit: 7, grade: 5,
        desc: 'Analyse theme, tone and literary devices in the poem.' },
      { title: 'Character Sketch: Macbeth', topic: 'Drama', points: 35, due: 12, submit: 6, grade: 4,
        desc: 'Write a character sketch of Macbeth with quotations from Act I and II.' },
      { title: 'Macbeth Act I Questions', topic: 'Drama', points: 30, due: -4, pastAll: 24, vary: 6,
        desc: 'Answer the scene-wise questions from Act I.' },
      { title: 'Letter to the Editor', topic: 'Writing', points: 25, due: -2, missing: true, excuse: 2,
        desc: 'Write a formal letter to a newspaper editor about climate awareness.' },
    ],
    quiz: {
      title: 'Literary Devices Check', topic: 'Poetry', minutes: 10, attempts: 7,
      questions: [
        { prompt: 'A comparison using "like" or "as" is a:', type: 'multiple_choice', points: 5, options: [{ text: 'Simile', correct: true }, { text: 'Metaphor', correct: false }, { text: 'Alliteration', correct: false }, { text: 'Irony', correct: false }] },
        { prompt: 'A metaphor directly states one thing is another.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
        { prompt: 'The main character of a tragedy is called the:', type: 'multiple_choice', points: 5, options: [{ text: 'Antagonist', correct: false }, { text: 'Protagonist', correct: true }, { text: 'Narrator', correct: false }, { text: 'Chorus', correct: false }] },
      ],
    },
    links: [
      { name: 'IGCSE English Literature 0486', url: 'https://www.cambridgeinternational.org/' },
      { name: 'Poetry Foundation', url: 'https://www.poetryfoundation.org/' },
    ],
    fileMaterial: { name: 'Essay-Checklist.txt', text: 'Essay Checklist\n- Clear introduction with a thesis\n- One idea per paragraph\n- Evidence and examples\n- Correct grammar and punctuation\n- Strong conclusion\n- Word count 450-550\n' },
    announcement: { title: 'Reading schedule for next week', body: 'We will discuss Poems 4-6 on Monday and begin Macbeth Act II on Wednesday. Bring your annotated copies.' },
    question: { title: 'Which novel should the class read next?', body: 'Vote between "The Little Prince" and "Animal Farm" and explain your choice in one sentence.' },
    comments: [
      { who: 'teacher', body: 'Essay checklist is attached in Materials. Follow it before submitting.' },
      { who: 3, body: 'Ma\'am, should the essay include a title?' },
      { who: 'teacher', body: 'Yes, give your essay a creative title.' },
    ],
    groups: ['Literature Circle A', 'Literature Circle B'],
    messages: [
      { student: 3, lines: [['student', 'Ma\'am, I have submitted my essay. Could you confirm it opened correctly?'], ['teacher', 'Yes, the file opened. I will return feedback by Friday.']] },
    ],
    groupChat: { name: 'English Reading Club', students: [3, 7, 8, 9], lines: [['teacher', 'Reading club meets Friday after school in Room 112.'], [7, 'I will bring my copy of the novel.']] },
  },

  {
    key: 'cs', title: 'Computer Science A-Level', code: 'CS 9618', section: 'Section A', room: 'Computer Lab 1',
    color: '#7C2D12', meeting: 'Tue/Thu 2:00-3:30 PM', folder: 'A-Level', teacher: TEACHER_EMAILS.cs,
    topics: ['Programming', 'Data Representation', 'Networks', 'Databases'],
    assignments: [
      { title: 'Python Basics: Variables and Loops', topic: 'Week 1 - Programming', points: 30, due: 3, submit: 12, grade: 9, file: true,
        desc: 'Complete the Python notebook exercises on variables, input, loops and conditions.' },
      { title: 'Functions Practice', topic: 'Week 2 - Programming', points: 40, due: 7, submit: 9, grade: 7,
        desc: 'Write the five functions specified in the worksheet with docstrings and tests.' },
      { title: 'SQL Queries Lab', topic: 'Databases', points: 35, due: 10, submit: 7, grade: 5,
        desc: 'Write SELECT, JOIN, GROUP BY and subquery statements for the school database.' },
      { title: 'Data Representation Assignment', topic: 'Data Representation', points: 25, due: -5, pastAll: 20, vary: 6,
        desc: 'Convert between binary, denary and hexadecimal; explain two\'s complement.' },
      { title: 'Binary Arithmetic Worksheet', topic: 'Data Representation', points: 20, due: -3, missing: true, excuse: 1,
        desc: 'Binary addition, subtraction and shift operations.' },
    ],
    quiz: {
      title: 'Python Syntax Check', topic: 'Programming', minutes: 8, attempts: 10,
      questions: [
        { prompt: 'Which keyword defines a function in Python?', type: 'multiple_choice', points: 5, options: [{ text: 'func', correct: false }, { text: 'def', correct: true }, { text: 'function', correct: false }, { text: 'fn', correct: false }] },
        { prompt: 'Python uses indentation to define code blocks.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
        { prompt: 'What is the index of the first element in a Python list?', type: 'multiple_choice', points: 5, options: [{ text: '0', correct: true }, { text: '1', correct: false }, { text: '-1', correct: false }, { text: 'start', correct: false }] },
        { prompt: 'Which function prints output?', type: 'multiple_choice', points: 5, options: [{ text: 'echo()', correct: false }, { text: 'console.log()', correct: false }, { text: 'print()', correct: true }, { text: 'write()', correct: false }] },
      ],
    },
    links: [
      { name: 'Python Downloads', url: 'https://www.python.org/downloads/' },
      { name: 'Cambridge CS 9618', url: 'https://www.cambridgeinternational.org/' },
    ],
    fileMaterial: { name: 'Python-Exercises.txt', text: 'Week 1 Python Exercises\n1. Ask the user for a name and print a greeting.\n2. Print numbers 1 to 20 using a loop.\n3. Check whether a number is even or odd.\n4. Build a simple multiplication table.\n5. Submit the .py file with comments.\n' },
    announcement: { title: 'Project repository shared', body: 'The starter code and weekly exercises are in the class GitHub repository. Accept the invitation and clone it before Thursday.' },
    question: { title: 'What is your best debugging tip?', body: 'Share one technique you use to find and fix bugs quickly.' },
    comments: [
      { who: 'teacher', body: 'Install Python 3.12 and VS Code before Thursday. Setup guide is in Materials.' },
      { who: 0, body: 'Sir, the repository link is not opening for me.' },
      { who: 'teacher', body: 'Check your email for the invitation; accept it while logged into GitHub.' },
    ],
    groups: ['Project Team Alpha', 'Project Team Beta'],
    messages: [
      { student: 8, lines: [['student', 'Sir, can I get feedback on my Python project structure?'], ['teacher', 'Sure. Push your code to the repo and bring your draft on Thursday.']] },
      { student: 10, lines: [['student', 'The SQL JOIN question is confusing.'], ['teacher', 'Start with the two tables that share the student id, then add the third table.']] },
    ],
    groupChat: { name: 'CS Project Teams', students: [8, 9, 10, 11], lines: [['teacher', 'Milestone 1 is due next week. Coordinate in your teams.'], [9, 'Alpha team will finish the database layer.'], [11, 'Beta is working on the UI mockups.']] },
  },

  {
    key: 'bio', title: 'Biotechnology', code: 'BT 301', section: 'Section A', room: 'Lab 3, Life Sciences',
    color: '#4C566A', meeting: 'Mon/Wed 1:00-2:30 PM', folder: 'University', teacher: TEACHER_EMAILS.bio,
    topics: ['Molecular Biology', 'Genetic Engineering', 'Techniques'],
    assignments: [
      { title: 'DNA Extraction Lab Report', topic: 'Molecular Biology', points: 50, due: 6, submit: 8, grade: 6, file: true,
        desc: 'Report on DNA extraction from fruit: principle, materials, procedure, results and discussion.' },
      { title: 'PCR Protocol Worksheet', topic: 'Techniques', points: 30, due: 3, submit: 7, grade: 5,
        desc: 'Label the PCR steps and calculate annealing temperatures for given primers.' },
      { title: 'CRISPR Case Study', topic: 'Genetic Engineering', points: 40, due: 11, submit: 6, grade: 4,
        desc: 'Review a CRISPR application in medicine and discuss ethical considerations.' },
      { title: 'Cell Biology MCQ Assignment', topic: 'Molecular Biology', points: 20, due: -6, pastAll: 16, vary: 6,
        desc: 'Multiple-choice questions on cell organelles, membranes and division.' },
      { title: 'Enzyme Kinetics Problem Set', topic: 'Techniques', points: 25, due: -2, missing: true, excuse: 2,
        desc: 'Michaelis-Menten and Lineweaver-Burk calculations.' },
    ],
    quiz: {
      title: 'Molecular Biology Basics', topic: 'Molecular Biology', minutes: 12, attempts: 7,
      questions: [
        { prompt: 'The structure of DNA is described as a:', type: 'multiple_choice', points: 5, options: [{ text: 'Single strand', correct: false }, { text: 'Double helix', correct: true }, { text: 'Triple helix', correct: false }, { text: 'Sheet', correct: false }] },
        { prompt: 'PCR is used to amplify DNA.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
        { prompt: 'Which base pairs with adenine in DNA?', type: 'multiple_choice', points: 5, options: [{ text: 'Guanine', correct: false }, { text: 'Cytosine', correct: false }, { text: 'Thymine', correct: true }, { text: 'Uracil', correct: false }] },
      ],
    },
    links: [
      { name: 'NCBI - Biotechnology Resources', url: 'https://www.ncbi.nlm.nih.gov/' },
      { name: 'DNA Learning Center', url: 'https://dnalc.cshl.edu/' },
    ],
    fileMaterial: { name: 'PCR-Protocol.txt', text: 'PCR Protocol (25 uL reaction)\n1. Mix master mix, primers, template DNA and water.\n2. Initial denaturation: 95 C for 3 min.\n3. 30 cycles: 95 C 30s, 55-60 C 30s, 72 C 45s.\n4. Final extension: 72 C for 5 min.\n5. Analyse products by gel electrophoresis.\n' },
    announcement: { title: 'Lab coats mandatory on Wednesday', body: 'The wet lab session requires lab coats, gloves and closed shoes. No student will be allowed without them.' },
    question: { title: 'Should gene editing in humans be allowed?', body: 'Give one scientific and one ethical argument for or against CRISPR use in humans.' },
    comments: [
      { who: 'teacher', body: 'PCR protocol is uploaded. Read it before the next lab.' },
      { who: 4, body: 'Ma\'am, which fruit gives the highest DNA yield?' },
      { who: 'teacher', body: 'Strawberry and banana work very well because of their ploidy and soft tissue.' },
    ],
    groups: ['Research Team A', 'Research Team B'],
    messages: [
      { student: 4, lines: [['student', 'Ma\'am, our gel image shows no bands.'], ['teacher', 'Check primer concentration and the annealing temperature; rerun with a positive control.']] },
    ],
    groupChat: { name: 'Biotech Research Groups', students: [4, 12, 13, 14], lines: [['teacher', 'Share your case-study slides in the group folder.'], [12, 'Team A will present first.']] },
  },

  {
    key: 'pks', title: 'Pakistan Studies', code: 'PKS 2059', section: 'Section C', room: 'Room 310',
    color: '#1E6F9B', meeting: 'Mon/Wed 9:00-10:00 AM', folder: 'SSC Humanities', teacher: TEACHER_EMAILS.pks,
    topics: ['Freedom Movement', 'Geography', 'Constitution'],
    assignments: [
      { title: 'Lahore Resolution Presentation', topic: 'Freedom Movement', points: 40, due: 8, submit: 8, grade: 6, file: true,
        desc: 'Prepare a 5-slide presentation on the Lahore Resolution of 1940 and its significance.' },
      { title: 'Map Work: Provinces and Capitals', topic: 'Geography', points: 25, due: 4, submit: 7, grade: 5,
        desc: 'Label the provinces, capitals, major rivers and neighbouring countries on the map.' },
      { title: 'Constitution of 1973 Notes', topic: 'Constitution', points: 30, due: 12, submit: 6, grade: 4,
        desc: 'Summarise the key features of the 1973 Constitution.' },
      { title: 'Freedom Movement MCQs', topic: 'Freedom Movement', points: 20, due: -5, pastAll: 15, vary: 6,
        desc: 'MCQ assignment on the Pakistan Movement 1857-1947.' },
      { title: 'Geography of Pakistan Essay', topic: 'Geography', points: 30, due: -3, missing: true, excuse: 1,
        desc: 'Write an essay on the physical regions and climate of Pakistan.' },
    ],
    quiz: {
      title: 'Pakistan History Quick Check', topic: 'Freedom Movement', minutes: 10, attempts: 7,
      questions: [
        { prompt: 'The Lahore Resolution was passed in:', type: 'multiple_choice', points: 5, options: [{ text: '1930', correct: false }, { text: '1940', correct: true }, { text: '1947', correct: false }, { text: '1956', correct: false }] },
        { prompt: 'Quaid-e-Azam Muhammad Ali Jinnah was the first Governor-General of Pakistan.', type: 'true_false', points: 5, options: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
        { prompt: 'Pakistan came into being on:', type: 'multiple_choice', points: 5, options: [{ text: '23 March 1940', correct: false }, { text: '14 August 1947', correct: true }, { text: '6 September 1965', correct: false }, { text: '16 December 1971', correct: false }] },
      ],
    },
    links: [
      { name: 'Government of Pakistan', url: 'https://www.pakistan.gov.pk/' },
      { name: 'National Archives of Pakistan', url: 'https://www.nationalarchives.gov.pk/' },
    ],
    fileMaterial: { name: 'Presentation-Guide.txt', text: 'Presentation Guide\n1. Title slide with name and class.\n2. Background of the event.\n3. Key personalities.\n4. Importance and results.\n5. Conclusion and references.\nKeep each slide to 5 bullet points.\n' },
    announcement: { title: 'Presentation schedule posted', body: 'Roll numbers 1-10 present on Monday; 11-20 on Wednesday. Time limit is 5 minutes per group.' },
    question: { title: 'Which leader inspired you the most?', body: 'Choose one leader of the Pakistan Movement and explain in two sentences why.' },
    comments: [
      { who: 'teacher', body: 'Presentation guide is attached. Rehearse timing before the class.' },
      { who: 5, body: 'Sir, can we present in pairs?' },
      { who: 'teacher', body: 'Yes, groups of two are allowed.' },
    ],
    groups: ['Presentation Group 1', 'Presentation Group 2'],
    messages: [
      { student: 5, lines: [['student', 'Sir, our slides are ready. Can we use the classroom projector?'], ['teacher', 'Yes, arrive five minutes early to connect the laptop.']] },
    ],
    groupChat: { name: 'Pakistan Studies Group', students: [5, 15, 16, 17], lines: [['teacher', 'Coordinate presentation topics so no group repeats.'], [15, 'Our group is covering the role of Allama Iqbal.']] },
  },
];

// ---------------------------------------------------------------- Main seeder
async function main() {
  const summary = { startedAt: new Date().toISOString(), base: BASE, wipedClasses: 0, classes: [], errors: [] };

  log('Target:', BASE);
  const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  log('Admin:', admin.user.name);

  // ---- 1. Wipe every class (permanent cascade) ----
  const all = await get('/admin/classes?state=all&limit=100', admin.token);
  const oldClasses = all.items || [];
  log('Existing classes to remove:', oldClasses.length);
  for (const c of oldClasses) {
    try {
      await del(`/classes/${c._id}?permanent=true`, admin.token);
      summary.wipedClasses++;
    } catch (e) {
      summary.errors.push(`wipe ${c.title}: ${e.message}`);
      warn('could not delete class', c.title, e.message.slice(0, 160));
    }
  }
  log('Permanently deleted classes:', summary.wipedClasses);

  // ---- 2. Users directory + logins ----
  const usersResp = await get('/users?limit=200', admin.token);
  const allUsers = usersResp.items || [];
  const studentUsers = allUsers.filter(u => u.role === 'student' && u.active !== false);
  const seedStudents = studentUsers.filter(u => /@student\.pk$/i.test(u.email));
  log('Students in directory:', studentUsers.length, '| seed students:', seedStudents.length);

  // Student login pool (first 12 seed students; Ahmed first for the main demo account).
  const ordered = [...seedStudents].sort((a, b) => {
    const ra = /ahmed\.khan@/i.test(a.email) ? -1 : 0;
    const rb = /ahmed\.khan@/i.test(b.email) ? -1 : 0;
    return ra - rb;
  });
  const loginStudents = ordered.slice(0, 12);
  const studentSessions = [];
  for (const u of loginStudents) {
    try {
      const s = await login(u.email, STUDENT_PASSWORD);
      studentSessions.push({ ...s, id: u._id, name: u.name, email: u.email });
    } catch (e) { warn('student login failed', u.email, e.message.slice(0, 120)); }
  }
  log('Student sessions ready:', studentSessions.length);
  const st = (i) => studentSessions[((i % studentSessions.length) + studentSessions.length) % studentSessions.length];

  // Teacher sessions.
  const teacherSessions = {};
  for (const [key, email] of Object.entries(TEACHER_EMAILS)) {
    try { teacherSessions[key] = await login(email, TEACHER_PASSWORD); }
    catch (e) { warn('teacher login failed', email, e.message.slice(0, 120)); }
  }

  // Clear old notifications for the main demo accounts (admin + first teacher + Ahmed).
  for (const sess of [admin, teacherSessions.phy, studentSessions[0]].filter(Boolean)) {
    try {
      const n = await get('/notifications?limit=200', sess.token);
      await pool(n.items || [], 6, (x) => del(`/notifications/${x._id}`, sess.token).catch(() => {}));
    } catch { /* non-critical */ }
  }

  // ---- 3. Build each class ----
  for (const bp of BLUEPRINTS) {
    const tSess = teacherSessions[bp.key] || admin;
    const tToken = tSess.token;
    const tName = tSess.user.name;
    const result = { key: bp.key, title: bp.title, posts: 0, submissions: 0, grades: 0, quizzes: 0, attendance: 0, messages: 0, errors: [] };
    log(`\n=== ${bp.title} (${tName}) ===`);

    // Class
    const created = await post('/classes', {
      title: bp.title, code: bp.code, section: bp.section, room: bp.room, color: bp.color,
      meetingInfo: bp.meeting, folder: bp.folder, description: bp.desc || `${bp.code} - ${bp.topics.join(', ')}.`,
    }, tToken);
    const klass = created.class;
    result.id = klass._id; result.joinCode = klass.joinCode;
    log('class created:', klass.joinCode);

    // Comment bank + grading categories (best effort).
    try {
      await patch(`/classes/${klass._id}`, {
        commentBank: [
          { label: 'Good work', text: 'Strong understanding of concepts. Keep it up.' },
          { label: 'Show working', text: 'Please show all steps in your working.' },
          { label: 'Revise', text: 'Revise the marked topic and resubmit.' },
        ],
        gradingCategories: [
          { name: 'Assignments', weight: 40 }, { name: 'Quizzes', weight: 20 },
          { name: 'Exams', weight: 30 }, { name: 'Participation', weight: 10 },
        ],
      }, tToken);
    } catch (e) { result.errors.push('class settings: ' + e.message.slice(0, 120)); }

    // Roster: bulk enroll every student account (no notification fan-out).
    try {
      const roster = await post(`/classes/${klass._id}/roster/import`, {
        members: studentUsers.map(u => ({ email: u.email, name: u.name, role: 'student' })),
      }, tToken);
      result.rosterAdded = roster.added;
    } catch (e) { result.errors.push('roster: ' + e.message.slice(0, 120)); }

    // ---- Classwork ----
    const cwIds = {};
    for (const a of bp.assignments) {
      const cw = await post(`/classes/${klass._id}/classwork`, {
        type: 'assignment', title: a.title, description: a.desc, topic: a.topic,
        pointsPossible: a.points, dueAt: iso(a.due), state: 'published', gradingCategory: 'Assignments',
      }, tToken);
      cwIds[a.title] = cw.classwork._id;
      result.posts++;

      if (a.pastAll) {
        // Past-due graded assignment: grade-all then vary individual scores.
        try {
          await post(`/classwork/${cw.classwork._id}/grade-all`, { points: a.pastAll, feedback: 'Good attempt overall. Review the marked questions.', return: true }, tToken);
          result.grades += studentUsers.length;
          const targets = studentSessions.slice(0, a.vary || 6);
          await pool(targets, 3, async (s, i) => {
            const pts = Math.max(8, Math.min(a.points, a.pastAll + ((i % 7) - 2) * 2));
            // find this student's submission via roster
            const roster = await get(`/classwork/${cw.classwork._id}/submissions`, tToken);
            const row = (roster.items || []).find(r => r.student && r.student._id === s.id);
            if (row && row.submission) {
              await post(`/submissions/${row.submission._id}/return`, { points: pts, feedback: FEEDBACK[i % FEEDBACK.length] }, tToken);
              result.grades++;
            }
          });
        } catch (e) { result.errors.push('past grade-all: ' + e.message.slice(0, 120)); }
        continue;
      }

      if (a.missing) {
        // Past-due with no submissions -> Missing automatically; excuse a few.
        for (let i = 0; i < (a.excuse || 1); i++) {
          const s = st(i + 2);
          try { await post(`/classwork/${cw.classwork._id}/excused`, { studentId: s.id, excused: true }, tToken); }
          catch (e) { result.errors.push('excuse: ' + e.message.slice(0, 100)); }
        }
        continue;
      }

      // Future assignment: students submit.
      const submitters = [];
      for (let i = 0; i < a.submit; i++) submitters.push(st(i + (a.title.length % 3)));
      const subResults = await pool(submitters, 3, async (s, i) => {
        const fd = new FormData();
        fd.append('text', `${SUBMISSION_NOTES[i % SUBMISSION_NOTES.length]}\n\nStudent: ${s.name}\nAssignment: ${a.title}`);
        if (a.file && i === 0) {
          fd.append('files', new Blob([`${a.title}\nStudent: ${s.name}\n\n${a.desc}\n\n[Worked solution with steps and final answer.]\n`], { type: 'text/plain' }), `${s.name.replace(/\s+/g, '_')}_${a.title.replace(/[^a-z0-9]+/gi, '_')}.txt`);
        }
        const r = await api('POST', `/classwork/${cw.classwork._id}/submit`, { token: s.token, form: fd });
        return { subId: r.submission._id, studentId: s.id };
      });
      const goodSubs = subResults.filter(Boolean).filter(r => !r.__error);
      result.submissions += goodSubs.length;

      // Grade/return the first N.
      const toGrade = goodSubs.slice(0, a.grade || 0);
      await pool(toGrade, 3, async (r, i) => {
        const pts = Math.round(a.points * (0.62 + ((i * 7) % 34) / 100));
        await post(`/submissions/${r.subId}/return`, { points: Math.min(a.points, pts), feedback: FEEDBACK[i % FEEDBACK.length] }, tToken);
        result.grades++;
      });
      // One draft grade on a later submission.
      const draft = goodSubs[a.grade];
      if (draft) {
        try { await patch(`/submissions/${draft.subId}/grade`, { draftPoints: Math.round(a.points * 0.7) }, tToken); } catch { /* optional */ }
      }
    }

    // ---- Quiz ----
    const q = bp.quiz;
    const quizCw = await post(`/classes/${klass._id}/classwork`, {
      type: 'quiz', title: q.title, description: 'Timed quiz - questions are randomized per student.',
      topic: q.topic, pointsPossible: q.questions.reduce((s, x) => s + x.points, 0),
      dueAt: iso(6), state: 'published',
      quiz: { timeLimitMinutes: q.minutes, shuffleQuestions: true, shuffleOptions: true, questions: q.questions },
    }, tToken);
    result.posts++;
    const quizId = quizCw.classwork._id;
    await pool(studentSessions.slice(0, q.attempts), 3, async (s) => {
      const started = await post(`/classwork/${quizId}/quiz-start`, {}, s.token);
      const qs = (started.quiz && started.quiz.questions) || [];
      const answers = qs.map((sq) => {
        const def = q.questions.find(d => d.prompt === sq.prompt);
        const correctTexts = def ? def.options.filter(o => o.correct).map(o => o.text) : [];
        const opt = (sq.options || []).find(o => correctTexts.includes(o.text));
        return { questionId: sq._id, selectedOptionIds: opt ? [opt._id] : [] };
      });
      await post(`/classwork/${quizId}/quiz-attempts`, { answers }, s.token);
      result.quizzes++;
    });

    // ---- Materials (link + uploaded file) ----
    for (const l of bp.links) {
      const m = await post(`/classes/${klass._id}/classwork`, {
        type: 'material', title: l.name, description: 'Reference material', topic: 'Resources', state: 'published',
      }, tToken);
      await post(`/classwork/${m.classwork._id}/materials/link`, { name: l.name, url: l.url }, tToken);
      result.posts++;
    }
    if (bp.fileMaterial) {
      const m = await post(`/classes/${klass._id}/classwork`, {
        type: 'material', title: bp.fileMaterial.name.replace('.txt', ''), description: 'Downloadable reference file', topic: 'Resources', state: 'published',
      }, tToken);
      const fd = new FormData();
      fd.append('files', new Blob([bp.fileMaterial.text], { type: 'text/plain' }), bp.fileMaterial.name);
      await api('POST', `/classwork/${m.classwork._id}/materials`, { token: tToken, form: fd });
      result.posts++;
    }

    // ---- Announcement + question ----
    const ann = await post(`/classes/${klass._id}/classwork`, {
      type: 'announcement', title: bp.announcement.title, description: bp.announcement.body, topic: 'Announcements', state: 'published',
    }, tToken);
    result.posts++;
    const question = await post(`/classes/${klass._id}/classwork`, {
      type: 'question', title: bp.question.title, description: bp.question.body, topic: 'Discussion', pointsPossible: 10, dueAt: iso(4), state: 'published',
    }, tToken);
    result.posts++;

    // ---- Stream comments ----
    for (const c of bp.comments) {
      const sess = c.who === 'teacher' ? tSess : st(c.who);
      try { await post(`/classes/${klass._id}/comments`, { body: c.body }, sess.token); }
      catch (e) { result.errors.push('comment: ' + e.message.slice(0, 100)); }
    }

    // ---- Groups ----
    for (let g = 0; g < bp.groups.length; g++) {
      const members = [st(g * 2).id, st(g * 2 + 1).id, st(g * 2 + 2).id, st(g * 2 + 3).id];
      try { await post(`/classes/${klass._id}/groups`, { name: bp.groups[g], members }, tToken); }
      catch (e) { result.errors.push('group: ' + e.message.slice(0, 100)); }
    }

    // ---- Attendance: 5 recent sessions for every enrolled student ----
    const rosterAll = studentUsers.map(u => u._id);
    for (let d = -4; d <= 0; d++) {
      const records = rosterAll.map((sid, i) => {
        const h = (i * 7 + (d + 4) * 3) % 11;
        const status = h === 0 ? 'absent' : h === 1 ? 'late' : h === 2 ? 'excused' : 'present';
        return { student: sid, status };
      });
      try {
        await post(`/attendance/classes/${klass._id}`, { sessionDate: iso(d), sessionLabel: `Session ${d + 5}`, records }, tToken);
        result.attendance++;
      } catch (e) { result.errors.push('attendance: ' + e.message.slice(0, 100)); }
    }

    // ---- Extension requests ----
    for (let e = 0; e < 2; e++) {
      const a = bp.assignments[e];
      const cwId = cwIds[a.title];
      if (!cwId) continue;
      const student = st(4 + e * 2);
      try {
        const req = await post(`/classwork/${cwId}/extension-requests`, { reason: e === 0 ? 'Family event - need two extra days to submit.' : 'Medical appointment this week; request a short extension.' }, student.token);
        if (e === 1 && req.request && req.request._id) {
          await patch(`/extension-requests/${req.request._id}`, { status: 'approved', extendedDueAt: iso(10), teacherNote: 'Approved. Please submit by the new date.' }, tToken);
        }
      } catch (err) { result.errors.push('extension: ' + err.message.slice(0, 100)); }
    }

    // ---- Direct messages ----
    for (const conv of bp.messages) {
      const student = st(conv.student);
      try {
        const createdConv = await post('/messages/conversations', { participantIds: [student.id], classId: klass._id, title: '' }, tToken);
        const cid = createdConv.conversation._id;
        for (const [from, text] of conv.lines) {
          const sess = from === 'teacher' ? tSess : student;
          await post(`/messages/conversations/${cid}/messages`, { body: text }, sess.token);
          result.messages++;
        }
      } catch (e) { result.errors.push('dm: ' + e.message.slice(0, 100)); }
    }
    // Group chat
    if (bp.groupChat) {
      try {
        const g = bp.groupChat;
        const createdConv = await post('/messages/conversations', {
          participantIds: g.students.map(i => st(i).id), classId: klass._id, title: g.name,
        }, tToken);
        const cid = createdConv.conversation._id;
        for (const [from, text] of g.lines) {
          const sess = from === 'teacher' ? tSess : st(from);
          await post(`/messages/conversations/${cid}/messages`, { body: text }, sess.token);
          result.messages++;
        }
      } catch (e) { result.errors.push('group chat: ' + e.message.slice(0, 100)); }
    }

    // ---- Verification reads ----
    result.verify = {};
    try {
      const [cwList, gradebook, analytics, att, groups, comments] = await Promise.all([
        get(`/classes/${klass._id}/classwork`, tToken).catch(() => null),
        get(`/classes/${klass._id}/gradebook`, tToken).catch(() => null),
        get(`/classes/${klass._id}/analytics`, tToken).catch(() => null),
        get(`/attendance/classes/${klass._id}/summary`, tToken).catch(() => null),
        get(`/classes/${klass._id}/groups`, tToken).catch(() => null),
        get(`/classes/${klass._id}/comments`, tToken).catch(() => null),
      ]);
      result.verify.classwork = cwList ? (cwList.items || []).length : 0;
      result.verify.gradebookStudents = gradebook && gradebook.rows ? gradebook.rows.length : (gradebook ? Object.keys(gradebook).length : 0);
      result.verify.analytics = !!analytics;
      result.verify.attendanceSessions = att ? att.sessions : 0;
      result.verify.groups = groups ? (groups.items || []).length : 0;
      result.verify.comments = comments ? (comments.items || []).length : 0;
    } catch (e) { result.errors.push('verify: ' + e.message.slice(0, 120)); }

    summary.classes.push(result);
    log(`done: posts=${result.posts} subs=${result.submissions} grades=${result.grades} quiz=${result.quizzes} att=${result.attendance} msg=${result.messages} errors=${result.errors.length}`);
  }

  // ---- 4. Support tickets (global feature) ----
  summary.support = [];
  const tickets = [
    { s: 0, category: 'account', subject: 'Cannot reset my password', message: 'I requested a password reset code but the email did not arrive. Please help.' },
    { s: 2, category: 'class', subject: 'Cannot see Physics 10 after joining', message: 'I joined with the class code but the class card is missing from my dashboard.' },
    { s: 5, category: 'bug', subject: 'PDF attachment fails to open', message: 'The PDF I uploaded in the assignment submission shows a preview error on mobile.' },
    { s: 8, category: 'question', subject: 'How are late penalties applied?', message: 'Could you explain how the daily late penalty changes the assignment score?' },
  ];
  for (const tk of tickets) {
    const s = st(tk.s);
    try {
      const created = await post('/support', { category: tk.category, subject: tk.subject, message: tk.message }, s.token);
      summary.support.push(created.ticket._id);
    } catch (e) { summary.errors.push('support: ' + e.message.slice(0, 140)); }
  }
  // Admin replies to + resolves the first ticket.
  try {
    if (summary.support[0]) {
      await patch(`/admin/support/${summary.support[0]}`, { status: 'resolved', reply: 'Hi, the reset email can take a minute. We have also resent it. Please check spam. - Admin' }, admin.token);
    }
  } catch (e) { summary.errors.push('support reply: ' + e.message.slice(0, 140)); }

  // ---- 5. Global verification ----
  summary.finalChecks = {};
  try {
    const ov = await get('/admin/overview', admin.token);
    summary.finalChecks.admin = ov ? { users: ov.users && ov.users.total, classes: ov.classes, submissions: ov.submissions && ov.submissions.total, support: ov.support && ov.support.open } : null;
  } catch (e) { summary.errors.push('overview: ' + e.message); }
  try {
    const me = studentSessions[0];
    const [unread, convs, myClasses, todo] = await Promise.all([
      get('/notifications/unread-count', me.token).catch(() => null),
      get('/messages/conversations', me.token).catch(() => null),
      get('/classes', me.token).catch(() => null),
      get('/me/todo', me.token).catch(() => null),
    ]);
    summary.finalChecks.student = {
      unreadNotifications: unread ? unread.unread : null,
      conversations: convs ? (convs.items || []).length : 0,
      classes: myClasses ? (myClasses.items || []).length : 0,
      todo: todo ? true : false,
    };
  } catch (e) { summary.errors.push('student checks: ' + e.message); }

  summary.finishedAt = new Date().toISOString();
  fs.writeFileSync(REPORT_PATH, JSON.stringify(summary, null, 2));
  log('\n================ SEED SUMMARY ================');
  log('Classes wiped:', summary.wipedClasses, '| created:', summary.classes.length);
  for (const c of summary.classes) {
    log(`- ${c.title}: posts ${c.posts}, submissions ${c.submissions}, grades ${c.grades}, quiz attempts ${c.quizzes}, attendance ${c.attendance}, messages ${c.messages}, verify`, JSON.stringify(c.verify));
  }
  log('Support tickets:', summary.support.length);
  log('Final checks:', JSON.stringify(summary.finalChecks));
  log('Errors:', summary.errors.length);
  summary.errors.slice(0, 25).forEach(e => warn(e));
  log('Report saved:', REPORT_PATH);
  if (summary.errors.length > 20) process.exitCode = 2;
}

main().catch((e) => { console.error('SEED FATAL:', e); process.exit(1); });
