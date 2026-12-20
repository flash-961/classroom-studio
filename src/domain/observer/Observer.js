'use strict';

const Account = require('../accounts/Account');

/*
 * OBSERVER pattern - abstract observer.
 * A concrete observer holds one Account and turns class-room events into the
 * notifications that account should receive. update() stays pure: it returns
 * payloads and lets the caller deliver them, so the domain never touches the
 * database.
 */
class Observer {
  #account;

  constructor(account) {
    if (new.target === Observer) throw new Error('Observer is abstract - extend it.');
    if (!(account instanceof Account)) throw new Error('Observer needs an Account.');
    this.#account = account;
  }

  get account() { return this.#account; }

  // Abstract: returns an array of notification payloads.
  update(event) { throw new Error('update() must be implemented by a subclass.'); }

  // Shared filter: audience kind, explicit recipient list and self-events.
  wants(event) {
    if (!event || !event.type) return false;
    if (event.audience && !event.audience.includes(this.account.getRole())) return false;
    if (Array.isArray(event.audienceIds) && event.audienceIds.length > 0
      && !event.audienceIds.map(String).includes(this.account.id)) return false;
    if (event.actorId && String(event.actorId) === this.account.id) return false;
    return true;
  }
}

module.exports = Observer;
