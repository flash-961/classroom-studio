'use strict';

/*
 * ABSTRACT product of the account hierarchy.
 *
 * OOP pillars demonstrated here:
 *  - Abstraction:   Account defines abstract operations (getRole) without impl.
 *  - Encapsulation: private fields (#) exposed only through getters.
 *  - Inheritance:   Student / Teacher / Admin extend it.
 *  - Polymorphism:  canTeach() / canAdminister() / describe() behave per subclass.
 */
class Account {
  #id;
  #name;
  #email;
  #school;

  constructor({ id = '', name = '', email = '', school = '' } = {}) {
    if (new.target === Account) throw new Error('Account is abstract - use AccountFactory.fromUser(doc).');
    if (!name) throw new Error('name is required.');
    this.#id = String(id || '');
    this.#name = String(name).trim();
    this.#email = String(email || '').trim().toLowerCase();
    this.#school = String(school || '').trim();
  }

  get id() { return this.#id; }
  get name() { return this.#name; }
  get email() { return this.#email; }
  get school() { return this.#school; }

  // Abstract operations - every subclass must implement them.
  getRole() { throw new Error('getRole() must be implemented by a subclass.'); }

  canTeach() { return false; }
  canAdminister() { return false; }
  describe() { return `${this.name} (${this.getRole()})`; }

  toJSON() {
    return { id: this.id, name: this.name, email: this.email, school: this.school, role: this.getRole() };
  }
}

module.exports = Account;
