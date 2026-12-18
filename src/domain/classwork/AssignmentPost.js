'use strict';

const ClassPost = require('./ClassPost');

// A regular assignment: students submit work and get a score.
class AssignmentPost extends ClassPost {
  constructor(payload = {}) {
    super({ ...payload, type: 'assignment' });
  }
  acceptsSubmissions() { return true; }
  displayType() { return 'Assignment'; }
}

module.exports = AssignmentPost;
