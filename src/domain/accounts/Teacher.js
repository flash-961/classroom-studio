'use strict';

const Account = require('./Account');

class Teacher extends Account {
  getRole() { return 'teacher'; }
  canTeach() { return true; }
}

module.exports = Teacher;
