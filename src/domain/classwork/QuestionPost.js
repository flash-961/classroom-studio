'use strict';

const ClassPost = require('./ClassPost');

// A short-answer / discussion question. Students may respond; teachers read replies.
class QuestionPost extends ClassPost {
  constructor(payload = {}) {
    super({ ...payload, type: 'question' });
  }
  acceptsSubmissions() { return true; }
  displayType() { return 'Question'; }
}

module.exports = QuestionPost;
