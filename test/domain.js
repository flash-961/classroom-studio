'use strict';
/* Unit checks for the OOP domain layer (no server or database needed).
   Run: node test/domain.js */
const assert = require('assert');
const ClassPost = require('../src/domain/classwork/ClassPost');
const PostFactory = require('../src/domain/classwork/PostFactory');
const AssignmentPost = require('../src/domain/classwork/AssignmentPost');
const MaterialPost = require('../src/domain/classwork/MaterialPost');
const { schemeFor, LetterScheme } = require('../src/domain/grading/GradingScheme');
const { penaltyFor, DailyPenalty } = require('../src/domain/grading/LatePenaltyPolicy');
const { buildClassTree, ClassComposite, TopicComposite, PostLeaf, ClassComponent } = require('../src/domain/composite/ClassComposite');
const Account = require('../src/domain/accounts/Account');
const AccountFactory = require('../src/domain/accounts/AccountFactory');
const Teacher = require('../src/domain/accounts/Teacher');
const Student = require('../src/domain/accounts/Student');
const Admin = require('../src/domain/accounts/Admin');
const ClassRoomSubject = require('../src/domain/observer/ClassRoomSubject');
const StudentObserver = require('../src/domain/observer/StudentObserver');
const TeacherObserver = require('../src/domain/observer/TeacherObserver');
const ClassRoom = require('../src/domain/classroom/ClassRoom');
const GradedSubmission = require('../src/domain/submissions/Submission');

let passed = 0;
function ok(label, fn) {
  try { fn(); passed += 1; console.log('PASS  ' + label); } catch (e) { console.log('FAIL  ' + label + ' :: ' + e.message); process.exitCode = 1; }
}

// Abstraction
ok('abstract base cannot be instantiated', () => assert.throws(() => new ClassPost({ title: 'x' }), /abstract/i));
ok('subclass must implement abstract operations', () => {
  class Broken extends ClassPost { constructor() { super({ type: 'x', title: 'x' }); } }
  assert.throws(() => new Broken().acceptsSubmissions(), /must be implemented/);
});

// Factory
ok('factory creates assignment', () => {
  const p = PostFactory.create('assignment', { title: 'Essay', pointsPossible: 50 });
  assert.ok(p instanceof AssignmentPost);
  assert.strictEqual(p.displayType(), 'Assignment');
  assert.strictEqual(p.acceptsSubmissions(), true);
  assert.strictEqual(p.maxScore(), 50);
});
ok('factory creates material with no score', () => {
  const p = PostFactory.create('material', { title: 'Reading', pointsPossible: 99 });
  assert.ok(p instanceof MaterialPost);
  assert.strictEqual(p.acceptsSubmissions(), false);
  assert.strictEqual(p.maxScore(), 0);
  assert.strictEqual(p.pointsPossible, 0);
});
ok('factory rejects unknown type', () => assert.throws(() => PostFactory.create('nope', { title: 'x' }), /Unknown/));

// Polymorphism
ok('quiz without questions accepts nothing', () => {
  const p = PostFactory.create('quiz', { title: 'Q', quiz: { questions: [] } });
  assert.strictEqual(p.acceptsSubmissions(), false);
});
ok('question post accepts submissions', () => {
  const p = PostFactory.create('question', { title: 'Why?' });
  assert.strictEqual(p.acceptsSubmissions(), true);
  assert.strictEqual(p.displayType(), 'Question');
});

// Encapsulation
ok('private state only through getters and validated setter', () => {
  const p = PostFactory.create('assignment', { title: '  A  ' });
  assert.strictEqual(p.title, 'A');
  assert.deepStrictEqual(Object.keys(p), []); // private fields are not exposed
  assert.throws(() => { p.title = '   '; }, /empty/);
});

// Strategy: grading schemes
ok('letter scheme', () => {
  assert.strictEqual(schemeFor('letter', 100).label(92), 'A');
  assert.strictEqual(new LetterScheme(100).label(55), 'F');
});
ok('percent scheme', () => assert.strictEqual(schemeFor('percent', 50).label(25), '50%'));
ok('points scheme is the default', () => assert.strictEqual(schemeFor(undefined, 10).label(7), '7/10'));

// Strategy: late penalty
ok('late penalty strategies', () => {
  const daily = penaltyFor(10);
  assert.ok(daily instanceof DailyPenalty);
  assert.strictEqual(daily.apply(80, 2), 64);
  assert.strictEqual(penaltyFor(0).apply(80, 5), 80);
});

// Composite
ok('class tree aggregates topics', () => {
  const docs = [
    { _id: 'c1', type: 'assignment', title: 'A1', topic: 'Unit 1', pointsPossible: 10 },
    { _id: 'c2', type: 'assignment', title: 'A2', topic: 'Unit 1', pointsPossible: 20 },
    { _id: 'c3', type: 'material', title: 'M1', topic: 'Unit 2' },
  ];
  const subs = [{ classwork: 'c1', student: 's1', status: 'submitted', grade: { points: 9 } }];
  const tree = buildClassTree(docs, subs);
  assert.ok(tree instanceof ClassComposite);
  assert.strictEqual(tree.maxMark(), 30);
  const report = tree.report('s1');
  assert.strictEqual(report.length, 2);
  const unit1 = report.find(r => r.topic === 'Unit 1');
  assert.strictEqual(unit1.pending, 1);
  assert.strictEqual(unit1.total, 9);
  assert.strictEqual(unit1.max, 30);
});

// ---------- Account hierarchy (inheritance + polymorphism) ----------
ok('abstract account cannot be instantiated', () => assert.throws(() => new Account({ name: 'x' }), /abstract/i));
ok('account factory returns role subclasses', () => {
  assert.ok(AccountFactory.fromUser({ _id: '1', name: 'T', role: 'teacher' }) instanceof Teacher);
  assert.ok(AccountFactory.fromUser({ _id: '2', name: 'S', role: 'student' }) instanceof Student);
  assert.ok(AccountFactory.fromUser({ _id: '3', name: 'A', role: 'admin' }) instanceof Admin);
  assert.strictEqual(AccountFactory.fromUser({ name: 'A', role: 'admin' }).canAdminister(), true);
  assert.strictEqual(AccountFactory.fromUser({ name: 'S' }).canTeach(), false);
});

// ---------- Observer pattern ----------
ok('subject attaches, detaches and notifies observers', () => {
  const subject = new ClassRoomSubject({ classId: 'c1', title: 'Physics' });
  const student = new StudentObserver(AccountFactory.fromUser({ _id: 's1', name: 'S', role: 'student' }));
  const teacher = new TeacherObserver(AccountFactory.fromUser({ _id: 't1', name: 'T', role: 'teacher' }));
  subject.attach(student).attach(teacher);
  assert.strictEqual(subject.observerCount, 2);
  const results = subject.notifyObservers({ type: 'classwork.published', actorId: 't1', actorName: 'T', title: 'HW', link: '/x', classId: 'c1' });
  assert.strictEqual(results[0].length, 1); // student notified of the new post
  assert.strictEqual(results[1].length, 0); // teacher is not in the student audience
  subject.detach(student);
  assert.strictEqual(subject.observerCount, 1);
});
ok('observers filter audience and their own events', () => {
  const subject = new ClassRoomSubject({ classId: 'c1' });
  subject.attach(new TeacherObserver(AccountFactory.fromUser({ _id: 't1', name: 'T', role: 'teacher' })));
  assert.strictEqual(subject.notifyObservers({ type: 'submission.created', actorId: 't1', studentName: 'S', title: 'HW' })[0].length, 0); // own event
  assert.strictEqual(subject.notifyObservers({ type: 'classwork.published', title: 'HW' })[0].length, 0); // wrong audience
  assert.strictEqual(subject.notifyObservers({ type: 'submission.created', actorId: 's1', studentName: 'S', title: 'HW' })[0].length, 1);
});

// ---------- ClassRoom (composite + observer root) ----------
ok('class room combines composite totals and observers', () => {
  const room = new ClassRoom({ id: 'c1', title: 'Physics' });
  room.addStudent('s1').attach(new StudentObserver(AccountFactory.fromUser({ _id: 's1', name: 'S' })));
  room.addPost('Unit 1', PostFactory.create('assignment', { title: 'A', pointsPossible: 10 }), [{ student: 's1', status: 'submitted', points: 8 }]);
  room.addPost('Unit 1', PostFactory.create('assignment', { title: 'B', pointsPossible: 20 }));
  assert.strictEqual(room.maxMark(), 30);
  assert.strictEqual(room.getTotalMark('s1'), 8);
  assert.strictEqual(room.countPending('s1'), 1);
  assert.strictEqual(room.observerCount, 1);
});

// ---------- Composite component abstraction ----------
ok('leaf and composite share ClassComponent', () => {
  assert.throws(() => new ClassComponent(), /abstract/i);
  assert.ok(new PostLeaf(PostFactory.create('material', { title: 'M' })) instanceof ClassComponent);
  assert.ok(new TopicComposite('T') instanceof ClassComponent);
});

// ---------- Announcement ----------
ok('factory creates announcement with no submissions', () => {
  const p = PostFactory.create('announcement', { title: 'Hello', pointsPossible: 50 });
  assert.strictEqual(p.displayType(), 'Announcement');
  assert.strictEqual(p.acceptsSubmissions(), false);
  assert.strictEqual(p.maxScore(), 0);
});

// ---------- Submission.applyGrade ----------
ok('only a teacher can grade; extra credit above the maximum is allowed', () => {
  const sub = new GradedSubmission({ pointsPossible: 10 });
  const teacher = AccountFactory.fromUser({ name: 'T', role: 'teacher' });
  const student = AccountFactory.fromUser({ name: 'S', role: 'student' });
  assert.throws(() => sub.applyGrade(student, { points: 5 }), /teacher/i);
  sub.applyGrade(teacher, { points: 9, feedback: 'Good' });
  assert.strictEqual(sub.points, 9);
  assert.strictEqual(sub.status, 'returned');
  sub.applyGrade(teacher, { points: 12, feedback: 'Extra credit' });
  assert.strictEqual(sub.points, 12);
  assert.throws(() => sub.applyGrade(teacher, { points: -1 }), /positive/);
  assert.deepStrictEqual(Object.keys(sub), []); // nothing leaks: state is in private fields
});

console.log(`\n${passed} domain checks passed`);
