const BASE = 'http://localhost:4000/api';
async function login(email, password) {
  const r = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const d = await r.json();
  return d.token;
}
async function api(token, path, opts = {}) {
  const r = await fetch(BASE + path, { ...opts, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', ...(opts.headers || {}) } });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body };
}

(async () => {
  const student = await login('ahmed.khan@student.pk', 'Student12345!');
  const teacher = await login('hraza@lums.edu.pk', 'Teacher12345!');
  if (!student || !teacher) throw new Error('login failed');

  // Find a CS assignment without a submission.
  const classes = (await api(student, '/classes')).body.items;
  const cs = classes.find(c => c.title.includes('Computer Science'));
  const cws = (await api(student, `/classes/${cs._id}/classwork`)).body.items;
  const cw = cws.find(x => x.type === 'assignment' && x.title === 'Functions Practice');
  console.log('assignment:', cw.title, '| due:', cw.dueAt);

  // 1) Student requests an extension.
  const req = await api(student, `/classwork/${cw._id}/extension-requests`, { method: 'POST', body: JSON.stringify({ reason: 'Doctor appointment - need two more days.', requestedDueAt: new Date(Date.now() + 9 * 864e5).toISOString() }) });
  console.log('request ->', req.status, req.body.request ? 'pending id ' + req.body.request._id : JSON.stringify(req.body));

  // 2) Teacher sees it.
  const list = await api(teacher, `/classwork/${cw._id}/extension-requests`);
  const item = list.body.items[0];
  console.log('teacher sees:', list.body.items.length, '| student:', item && item.student && item.student.name, '| status:', item && item.status);

  // 3) Teacher approves with a due date.
  const approvedDue = new Date(Date.now() + 3 * 864e5).toISOString();
  const dec = await api(teacher, `/extension-requests/${item._id}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved', extendedDueAt: approvedDue }) });
  console.log('approve ->', dec.status, dec.body.request && dec.body.request.status, dec.body.request && dec.body.request.extendedDueAt);

  // 4) Student now sees the effective due date.
  const mine = await api(student, `/classwork/${cw._id}/extension-requests`);
  console.log('student effectiveDueAt:', mine.body.effectiveDueAt ? String(mine.body.effectiveDueAt).slice(0, 10) : null, '(original', String(cw.dueAt).slice(0, 10) + ')');

  // 5) Submitting now is not late (extension due date is in the future).
  const sub = await api(student, `/classwork/${cw._id}/submit`, { method: 'POST', body: JSON.stringify({ text: 'Extension test submission' }) });
  console.log('submit ->', sub.status, '| late:', sub.body.submission && sub.body.submission.late);

  // 6) Cleanup: remove the submission and extension request.
  await api(student, `/submissions/${sub.body.submission._id}/unsubmit`, { method: 'POST', body: '{}' });
  console.log('cleaned up (unsubmitted; extension left as demo data)');
})().catch(e => { console.error(e); process.exit(1); });
