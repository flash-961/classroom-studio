'use strict';

const PostFactory = require('../classwork/PostFactory');

/*
 * COMPOSITE pattern: a Class is a tree of Topics containing Posts.
 * Leaves (PostLeaf) and groups (TopicComposite/ClassComposite) share the same
 * operations - countPending(), getTotalMark(), maxMark() - so callers can work
 * on a single post or a whole topic without knowing which they have.
 */
class ClassComponent {
  constructor() {
    if (new.target === ClassComponent) throw new Error('ClassComponent is abstract - use PostLeaf or TopicComposite.');
  }

  // Abstract operations shared by leaves and composites.
  countPending() { throw new Error('countPending() must be implemented by a subclass.'); }
  getTotalMark() { throw new Error('getTotalMark() must be implemented by a subclass.'); }
  maxMark() { throw new Error('maxMark() must be implemented by a subclass.'); }
  items() { throw new Error('items() must be implemented by a subclass.'); }
  summary() { throw new Error('summary() must be implemented by a subclass.'); }
}

class PostLeaf extends ClassComponent {
  constructor(post, states = []) {
    super();
    this.post = post;
    this.states = states; // [{ student, status, points }]
  }
  stateFor(studentId) {
    return this.states.find(s => String(s.student) === String(studentId)) || null;
  }
  countPending(studentId) {
    if (!this.post.acceptsSubmissions()) return 0;
    const st = this.stateFor(studentId);
    return st && ['submitted', 'returned', 'excused', 'complete'].includes(st.status) ? 0 : 1;
  }
  getTotalMark(studentId) {
    const st = this.stateFor(studentId);
    return st && typeof st.points === 'number' ? st.points : 0;
  }
  maxMark() { return this.post.maxScore(); }
  items() { return [this.post]; }
  summary(studentId) {
    return { topic: null, title: this.post.title, pending: this.countPending(studentId), total: this.getTotalMark(studentId), max: this.maxMark(), count: 1 };
  }
}

class TopicComposite extends ClassComponent {
  constructor(name = 'General') {
    super();
    this.name = name;
    this.children = [];
  }
  add(child) { this.children.push(child); return child; }
  countPending(studentId) { return this.children.reduce((n, c) => n + c.countPending(studentId), 0); }
  getTotalMark(studentId) { return this.children.reduce((n, c) => n + c.getTotalMark(studentId), 0); }
  maxMark() { return this.children.reduce((n, c) => n + c.maxMark(), 0); }
  items() { return this.children.flatMap(c => c.items()); }
  summary(studentId) {
    return {
      topic: this.name,
      pending: this.countPending(studentId),
      total: this.getTotalMark(studentId),
      max: this.maxMark(),
      count: this.children.reduce((n, c) => n + (c.children ? c.summary(studentId).count : 1), 0),
    };
  }
}

class ClassComposite extends TopicComposite {
  report(studentId) { return this.children.map(t => t.summary(studentId)); }
}

// Builds the tree from classwork documents + submission states.
function buildClassTree(classworkDocs, submissions = []) {
  const root = new ClassComposite('Class');
  const topics = new Map();
  for (const raw of classworkDocs) {
    const cw = raw && raw.toObject ? raw.toObject() : raw;
    const topicName = (cw.topic && String(cw.topic).trim()) || 'General';
    if (!topics.has(topicName)) {
      const topic = new TopicComposite(topicName);
      topics.set(topicName, topic);
      root.add(topic);
    }
    const post = PostFactory.create(cw.type, cw);
    const states = submissions
      .filter(s => String(s.classwork) === String(cw._id))
      .map(s => ({ student: s.student, status: s.status, points: s.grade && s.grade.points }));
    topics.get(topicName).add(new PostLeaf(post, states));
  }
  return root;
}

module.exports = { ClassComponent, ClassComposite, TopicComposite, PostLeaf, buildClassTree };
