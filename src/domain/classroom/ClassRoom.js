'use strict';

const { ClassComposite, TopicComposite, PostLeaf, buildClassTree } = require('../composite/ClassComposite');
const ClassRoomSubject = require('../observer/ClassRoomSubject');

/*
 * ClassRoom - the domain root of a class.
 *
 * Combines three patterns:
 *  - COMPOSITE: it owns a ClassComposite tree (topics -> posts) and exposes the
 *    shared operations countPending() / getTotalMark() / maxMark().
 *  - OBSERVER:  it is the concrete subject's home - students and teachers
 *    attach to it and notifyObservers() fans events out to them.
 *  - ENCAPSULATION: members, topics and observers are private (#), reachable
 *    only through methods.
 */
class ClassRoom {
  #id;
  #title;
  #owner;
  #students = new Map();
  #topics = new Map();
  #subject;
  #root;

  constructor({ id = '', title = 'Class', owner = null } = {}) {
    this.#id = String(id || '');
    this.#title = String(title || 'Class');
    this.#owner = owner;
    this.#subject = new ClassRoomSubject({ classId: this.#id, title: this.#title });
    this.#root = new ClassComposite(this.#title);
  }

  get id() { return this.#id; }
  get title() { return this.#title; }
  get owner() { return this.#owner; }
  get subject() { return this.#subject; }
  get studentCount() { return this.#students.size; }
  get observerCount() { return this.#subject.observerCount; }

  addStudent(student) {
    const id = String((student && (student._id || student.id)) || student || '');
    if (!id) throw new Error('addStudent() needs a student id or document.');
    this.#students.set(id, student);
    return this;
  }

  hasStudent(id) { return this.#students.has(String(id)); }

  addTopic(name) {
    const key = String(name || 'General').trim() || 'General';
    if (!this.#topics.has(key)) {
      const topic = new TopicComposite(key);
      this.#topics.set(key, topic);
      this.#root.add(topic);
    }
    return this.#topics.get(key);
  }

  addPost(topicName, post, states = []) {
    this.addTopic(topicName).add(new PostLeaf(post, states));
    return this;
  }

  attach(observer) { this.#subject.attach(observer); return this; }
  detach(observer) { this.#subject.detach(observer); return this; }

  notifyObservers(event) {
    return this.#subject.notifyObservers({ classId: this.#id, ...event });
  }

  countPending(studentId) { return this.#root.countPending(studentId); }
  getTotalMark(studentId) { return this.#root.getTotalMark(studentId); }
  maxMark() { return this.#root.maxMark(); }
  report(studentId) { return this.#root.report(studentId); }

  // Build a room from stored classwork + submission documents.
  static fromDocs(klass = {}, classworkDocs = [], submissions = []) {
    const room = new ClassRoom({ id: klass._id || klass.id, title: klass.title, owner: klass.owner });
    const tree = buildClassTree(classworkDocs, submissions);
    room.#root = tree;
    for (const topic of tree.children) room.#topics.set(topic.name, topic);
    return room;
  }
}

module.exports = ClassRoom;
