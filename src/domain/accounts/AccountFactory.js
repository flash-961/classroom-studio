'use strict';

const Admin = require('./Admin');
const Student = require('./Student');
const Teacher = require('./Teacher');

/*
 * FACTORY for the account hierarchy: callers hand it a plain user document
 * and get back the right concrete Account subclass without knowing which.
 */
class AccountFactory {
  static fromUser(user = {}) {
    const base = { id: user._id || user.id, name: user.name, email: user.email, school: user.school };
    switch (String(user.role || 'student')) {
      case 'admin': return new Admin(base);
      case 'teacher': return new Teacher(base);
      default: return new Student(base);
    }
  }
}

module.exports = AccountFactory;
