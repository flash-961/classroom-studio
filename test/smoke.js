/* End-to-end smoke test against a running server (http://localhost:4000). */
const BASE = process.env.BASE || 'http://localhost:4000/api';
let failures = 0;
function ok(cond, msg) { console.log((cond ? 'PASS' : 'FAIL') + '  ' + msg); if (!cond) failures++; }

async function api(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form; else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers, res };
}

(async () => {
  const rnd = Date.now();

  // register teacher + student (self-registration requires email verification;
  // in development the server returns the code so the test can complete it)
  async function signup(name, email, role) {
    const start = await api('POST', '/auth/register/start', { body: { name, email, password: 'Password123!', role } });
    if (!start.data.devCode) throw new Error('No devCode returned - SMTP is configured. Run tests against a server with SMTP disabled.');
    return api('POST', '/auth/register/verify', { body: { email, code: start.data.devCode } });
  }
  let r = await signup('T Teacher', `t${rnd}@x.com`, 'teacher');
  ok(r.status === 201 && r.data.token, 'register teacher (email verified)');
  const teacher = r.data.token;

  r = await signup('S Student', `s${rnd}@x.com`, 'student');
  ok(r.status === 201 && r.data.token, 'register student (email verified)');
  const student = r.data.token;
  const studentId = r.data.user._id;

  // bad login
  r = await api('POST', '/auth/login', { body: { email: `t${rnd}@x.com`, password: 'wrong' } });
  ok(r.status === 401, 'login rejects wrong password');

  // create class
  r = await api('POST', '/classes', { token: teacher, body: { title: 'Test Class', code: 'TST 101' } });
  ok(r.status === 201 && r.data.class.joinCode, 'create class');
  const classId = r.data.class._id;
  const joinCode = r.data.class.joinCode;

  // student join
  r = await api('POST', '/classes/join', { token: student, body: { joinCode } });
  ok(r.status === 200, 'student join class');

  // members
  r = await api('GET', `/classes/${classId}/members`, { token: teacher });
  ok(r.data.items.some(m => m.userId.toString() === studentId.toString()), 'roster has student');

  // create assignment
  r = await api('POST', `/classes/${classId}/classwork`, { token: teacher, body: { title: 'Essay', type: 'assignment', pointsPossible: 50, dueAt: new Date(Date.now() + 86400000).toISOString() } });
  ok(r.status === 201 && r.data.classwork._id, 'create assignment');
  const cwId = r.data.classwork._id;

  // student cannot create classwork
  r = await api('POST', `/classes/${classId}/classwork`, { token: student, body: { title: 'nope' } });
  ok(r.status === 403, 'student cannot create classwork');

  // upload a class material (teacher)
  let fd = new FormData();
  fd.append('files', new Blob(['hello class material'], { type: 'text/plain' }), 'notes.txt');
  r = await api('POST', `/classwork/${cwId}/materials`, { token: teacher, form: fd });
  ok(r.status === 201 && r.data.materials.length === 1, 'upload class material');
  const materialUpload = r.data.added[0].upload;

  // individual download
  r = await api('GET', `/files/${materialUpload}/download`, { token: student });
  ok(r.status === 200 && Buffer.from(r.data).toString('utf8') === 'hello class material', 'individual file download');
  ok((r.headers.get('content-disposition') || '').includes('notes.txt'), 'download has filename');

  // materials.zip
  r = await api('GET', `/files/classwork/${cwId}/materials.zip`, { token: student });
  const mzip = Buffer.from(r.data);
  ok(r.status === 200 && mzip.slice(0, 2).toString('latin1') === 'PK' && mzip.length > 50, `materials.zip (${mzip.length} bytes, PK=${mzip.slice(0,2).toString('latin1')})`);

  // student submit with a file
  fd = new FormData();
  fd.append('text', 'Here is my essay.');
  fd.append('files', new Blob(['my submission content'], { type: 'text/plain' }), 'essay.txt');
  r = await api('POST', `/classwork/${cwId}/submit`, { token: student, form: fd });
  ok(r.status === 201 && r.data.submission.status === 'submitted', 'student submit with file');
  const subId = r.data.submission._id;
  const subUpload = r.data.submission.files[0].upload;

  // student can unsubmit, remove the file, and resubmit
  r = await api('POST', `/submissions/${subId}/unsubmit`, { token: student, body: {} });
  ok(r.status === 200 && r.data.submission.status === 'assigned', 'student unsubmit');
  r = await api('DELETE', `/submissions/${subId}/files/${r.data.submission.files[0]._id}`, { token: student });
  ok(r.status === 200 && r.data.submission.files.length === 0, 'student removes file after unsubmit');
  fd = new FormData();
  fd.append('text', 'Here is my essay.');
  fd.append('files', new Blob(['my submission content'], { type: 'text/plain' }), 'essay.txt');
  r = await api('POST', `/classwork/${cwId}/submit`, { token: student, form: fd });
  ok(r.status === 201 && r.data.submission.status === 'submitted' && r.data.submission.files.length === 1, 'student resubmits with file');

  // submission file download by teacher
  r = await api('GET', `/files/${subUpload}/download`, { token: teacher });
  ok(r.status === 200 && Buffer.from(r.data).toString('utf8') === 'my submission content', 'teacher downloads submission file');

  // submissions.zip
  r = await api('GET', `/files/classwork/${cwId}/submissions.zip`, { token: teacher });
  const szip = Buffer.from(r.data);
  ok(r.status === 200 && szip.slice(0, 2).toString('latin1') === 'PK', `submissions.zip (${szip.length} bytes)`);

  // student cannot see submissions.zip
  r = await api('GET', `/files/classwork/${cwId}/submissions.zip`, { token: student });
  ok(r.status === 403, 'student blocked from submissions.zip');

  // grade + return
  r = await api('PATCH', `/submissions/${subId}/grade`, { token: teacher, body: { points: 45, feedback: 'Great work' } });
  ok(r.status === 200, 'grade submission');
  r = await api('POST', `/submissions/${subId}/return`, { token: teacher });
  ok(r.status === 200 && r.data.submission.status === 'returned' && r.data.submission.grade.points === 45, 'return grade');

  // student sees grade
  r = await api('GET', `/classwork/${cwId}/my-submission`, { token: student });
  ok(r.data.submission && r.data.submission.grade.points === 45, 'student sees returned grade');

  // notifications for student
  r = await api('GET', '/notifications', { token: student });
  ok(r.data.total >= 1 && r.data.unread >= 1, `student has notifications (unread=${r.data.unread})`);

  // gradebook
  r = await api('GET', `/classes/${classId}/gradebook`, { token: teacher });
  ok(r.status === 200 && r.data.rows.some(row => row.earned === 45), 'gradebook has earned');
  r = await api('GET', `/classes/${classId}/gradebook.csv`, { token: teacher });
  ok(r.status === 200 && Buffer.from(r.data).toString('utf8').includes('Student'), 'gradebook CSV export');

  // submissions CSV
  r = await api('GET', `/classwork/${cwId}/submissions.csv`, { token: teacher });
  ok(r.status === 200 && Buffer.from(r.data).toString('utf8').includes('S Student'), 'submissions CSV');

  // attendance
  r = await api('POST', `/attendance/classes/${classId}`, { token: teacher, body: { sessionDate: new Date().toISOString(), records: [{ student: studentId, status: 'present' }] } });
  ok(r.status === 201, 'take attendance');
  r = await api('GET', `/attendance/classes/${classId}/summary`, { token: teacher });
  ok(r.data.items.some(s => s.present === 1), 'attendance summary');
  r = await api('GET', `/attendance/classes/${classId}/attendance.csv`, { token: teacher });
  ok(r.status === 200 && Buffer.from(r.data).toString('utf8').includes('Student'), 'attendance CSV');

  // messaging
  r = await api('POST', '/messages/conversations', { token: teacher, body: { participantIds: [studentId], title: 'Hi' } });
  const convId = r.data.conversation._id;
  ok(!!convId, 'create conversation');
  r = await api('POST', `/messages/conversations/${convId}/messages`, { token: teacher, body: { body: 'Welcome!' } });
  ok(r.status === 201, 'send message');
  r = await api('GET', `/messages/conversations/${convId}/messages`, { token: student });
  ok(r.data.items.length === 1 && r.data.items[0].body === 'Welcome!', 'student reads message');
  r = await api('GET', '/messages/unread-count', { token: student });
  ok(r.data.unread >= 1, `unread messages (${r.data.unread})`);
  // edit own message
  const msgId = r.data.items ? r.data.items[0]._id : null;
  r = await api('GET', `/messages/conversations/${convId}/messages`, { token: teacher });
  const own = r.data.items[0]._id;
  r = await api('PATCH', `/messages/messages/${own}`, { token: teacher, body: { body: 'Welcome!!' } });
  ok(r.status === 200 && r.data.message.editedAt, 'edit own message');

  // analytics
  r = await api('GET', `/classes/${classId}/analytics`, { token: teacher });
  ok(r.status === 200 && r.data.summary && typeof r.data.summary.submissionRate === 'number', `analytics (submissionRate=${r.data.summary.submissionRate})`);

  // full class export zip
  r = await api('GET', `/files/classes/${classId}/export.zip`, { token: teacher });
  const ezip = Buffer.from(r.data);
  ok(r.status === 200 && ezip.slice(0, 2).toString('latin1') === 'PK', `full class export.zip (${ezip.length} bytes)`);

  // class materials zip
  r = await api('GET', `/files/classes/${classId}/materials.zip`, { token: student });
  ok(r.status === 200 && Buffer.from(r.data).slice(0, 2).toString('latin1') === 'PK', 'class materials.zip');

  // native quiz
  r = await api('POST', `/classes/${classId}/classwork`, { token: teacher, body: { title: 'Quiz', type: 'quiz', pointsPossible: 10, quiz: { questions: [{ prompt: '2+2?', type: 'multiple_choice', points: 10, options: [{ text: '3', correct: false }, { text: '4', correct: true }] }] } } });
  const quizId = r.data.classwork._id;
  const qq = r.data.classwork.quiz.questions[0];
  const correctOpt = qq.options.find(o => o.correct)._id;
  // questions hidden until the student explicitly starts the quiz
  r = await api('GET', `/classwork/${quizId}`, { token: student });
  ok(r.data.quizLocked === true && (r.data.classwork.quiz.questions || []).length === 0, 'questions hidden before starting quiz');
  r = await api('POST', `/classwork/${quizId}/quiz-start`, { token: student });
  ok(r.status === 201 && r.data.quiz.questions.length === 1, 'student starts quiz and receives assigned questions');
  const assigned = r.data.quiz.questions[0];
  const assignedCorrect = qq.options.find(o => o.correct)._id; // single option set, shuffled order only
  ok(!(assigned.options || []).some(o => 'correct' in o), 'answer key hidden from students');
  r = await api('POST', `/classwork/${quizId}/quiz-attempts`, { token: student, body: { answers: [{ questionId: assigned._id, selectedOptionIds: [assignedCorrect] }] } });
  ok(r.status === 201 && r.data.result.autoScore === 10, `quiz auto-grade (${r.data.result.autoScore}/${r.data.result.maxScore})`);
  // after a returned attempt the student may review the correct answers
  r = await api('GET', `/classwork/${quizId}`, { token: student });
  ok((r.data.classwork.quiz.questions[0].options || []).some(o => o.correct === true), 'answer key shown after grading');

  // trash + restore classwork
  r = await api('DELETE', `/classwork/${quizId}`, { token: teacher });
  ok(r.status === 200, 'trash classwork');
  r = await api('POST', `/classwork/${quizId}/restore`, { token: teacher });
  ok(r.status === 200, 'restore classwork');

  console.log('\n' + (failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`));
  process.exit(failures === 0 ? 0 : 1);
})().catch(e => { console.error('SMOKE ERROR', e); process.exit(1); });
