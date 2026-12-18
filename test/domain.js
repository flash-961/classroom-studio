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
const { buildClassTree, ClassComposite } = require('../src/domain/composite/ClassComposite');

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

console.log(`\n${passed} domain checks passed`);
