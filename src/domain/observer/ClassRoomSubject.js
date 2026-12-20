'use strict';

const Subject = require('./Subject');

/*
 * OBSERVER pattern - concrete subject: one classroom (ClassRoom) is the thing
 * being watched. Students and teachers attach to it and are notified when
 * classwork is posted, submitted or graded.
 */
class ClassRoomSubject extends Subject {
  #classId;
  #title;

  constructor({ classId = '', title = '' } = {}) {
    super();
    this.#classId = String(classId || '');
    this.#title = String(title || '');
  }

  get classId() { return this.#classId; }
  get title() { return this.#title; }
}

module.exports = ClassRoomSubject;
