'use strict';

const Observer = require('./Observer');

/*
 * OBSERVER pattern - abstract subject.
 * Keeps a private list of observers and fans an event out to them.
 */
class Subject {
  #observers = [];

  constructor() {
    if (new.target === Subject) throw new Error('Subject is abstract - extend it.');
  }

  attach(observer) {
    if (!(observer instanceof Observer)) throw new Error('attach() expects an Observer.');
    if (!this.#observers.includes(observer)) this.#observers.push(observer);
    return this;
  }

  detach(observer) {
    this.#observers = this.#observers.filter(o => o !== observer);
    return this;
  }

  get observerCount() { return this.#observers.length; }

  // Returns one result per observer (arrays of notification payloads).
  notifyObservers(event) {
    return this.#observers.map(o => o.update(event));
  }
}

module.exports = Subject;
