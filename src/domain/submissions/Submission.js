'use strict';

const Account = require('../accounts/Account');

/*
 * Domain submission with an encapsulated grade.
 *
 *  - Encapsulation: #points / #feedback / #gradedBy are private; they change
 *    only through applyGrade(), which validates the actor and the values.
 *  - Only a Teacher (or Admin) can grade - enforced here, not only in the UI.
 */
class Submission {
  #studentId;
  #classworkId;
  #pointsPossible;
  #points;
  #feedback;
  #status;
  #gradedBy;

  constructor({ studentId = '', classworkId = '', pointsPossible = 0, status = 'assigned' } = {}) {
    this.#studentId = String(studentId || '');
    this.#classworkId = String(classworkId || '');
    this.#pointsPossible = Math.max(0, Number(pointsPossible) || 0);
    this.#status = status;
    this.#points = undefined;
    this.#feedback = '';
    this.#gradedBy = null;
  }

  get studentId() { return this.#studentId; }
  get classworkId() { return this.#classworkId; }
  get pointsPossible() { return this.#pointsPossible; }
  get points() { return this.#points; }
  get feedback() { return this.#feedback; }
  get status() { return this.#status; }
  get gradedBy() { return this.#gradedBy; }

  applyGrade(actor, { points, feedback } = {}) {
    if (!(actor instanceof Account)) throw new Error('applyGrade() needs a signed-in account.');
    if (!actor.canTeach()) throw new Error('Only a teacher can grade a submission.');

    if (points !== undefined && points !== null && points !== '') {
      const n = Number(points);
      if (!Number.isFinite(n) || n < 0) throw new Error('points must be zero or a positive number.');
      if (this.#pointsPossible > 0 && n > this.#pointsPossible) throw new Error(`points cannot be more than ${this.#pointsPossible}.`);
      this.#points = Math.round(n * 100) / 100;
    }
    if (feedback !== undefined) this.#feedback = String(feedback || '').slice(0, 10000);
    this.#gradedBy = actor.id;
    this.#status = 'returned';
    return this;
  }

  toGrade() {
    return { points: this.#points, feedback: this.#feedback, gradedBy: this.#gradedBy, status: this.#status };
  }
}

module.exports = Submission;
