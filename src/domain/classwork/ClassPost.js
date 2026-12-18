'use strict';

/*
 * ABSTRACT base class for every classwork post.
 *
 * OOP pillars demonstrated here:
 *  - Abstraction:   ClassPost defines the shape (abstract operations) without impl.
 *  - Encapsulation: private fields (#) exposed only through getters/setters.
 *  - Inheritance:   AssignmentPost / QuizPost / MaterialPost / QuestionPost extend it.
 *  - Polymorphism:  acceptsSubmissions() / displayType() behave per subclass.
 */
class ClassPost {
  #type;
  #title;
  #description;
  #pointsPossible;
  #dueAt;
  #state;

  constructor({ type, title, description = '', pointsPossible = 0, dueAt = null, state = 'published' }) {
    if (new.target === ClassPost) throw new Error('ClassPost is abstract - use PostFactory.create(type, payload).');
    if (!title || !String(title).trim()) throw new Error('title is required.');
    this.#type = String(type);
    this.#title = String(title).trim();
    this.#description = String(description);
    this.#pointsPossible = Math.max(0, Number(pointsPossible) || 0);
    this.#dueAt = dueAt ? new Date(dueAt) : null;
    this.#state = ['draft', 'scheduled', 'published'].includes(state) ? state : 'published';
  }

  // Encapsulated read access.
  get type() { return this.#type; }
  get title() { return this.#title; }
  get description() { return this.#description; }
  get pointsPossible() { return this.#pointsPossible; }
  get dueAt() { return this.#dueAt; }
  get state() { return this.#state; }

  set title(value) {
    if (!value || !String(value).trim()) throw new Error('title cannot be empty.');
    this.#title = String(value).trim();
  }

  // Abstract operations - every subclass must implement them.
  acceptsSubmissions() { throw new Error('acceptsSubmissions() must be implemented by a subclass.'); }
  displayType() { throw new Error('displayType() must be implemented by a subclass.'); }

  // Template method shared by all subclasses.
  maxScore() { return this.acceptsSubmissions() ? this.#pointsPossible : 0; }
  toSummary() {
    return {
      type: this.type,
      title: this.title,
      displayType: this.displayType(),
      acceptsSubmissions: this.acceptsSubmissions(),
      maxScore: this.maxScore(),
      pointsPossible: this.pointsPossible,
      dueAt: this.dueAt,
      state: this.state,
    };
  }
}

module.exports = ClassPost;
