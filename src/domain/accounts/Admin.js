'use strict';

const Account = require('./Account');

class Admin extends Account {
  getRole() { return 'admin'; }
  canTeach() { return true; }
  canAdminister() { return true; }
}

module.exports = Admin;
