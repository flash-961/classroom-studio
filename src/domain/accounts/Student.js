'use strict';

const Account = require('./Account');

class Student extends Account {
  getRole() { return 'student'; }
}

module.exports = Student;
