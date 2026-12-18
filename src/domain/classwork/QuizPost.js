'use strict';

const ClassPost = require('./ClassPost');

// A quiz: only accepts attempts once it has questions.
class QuizPost extends ClassPost {
  #questionCount;
  #timeLimitMinutes;

  constructor(payload = {}) {
    super({ ...payload, type: 'quiz' });
    const quiz = payload.quiz || {};
    this.#questionCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
    this.#timeLimitMinutes = Math.max(0, Number(quiz.timeLimitMinutes) || 0);
  }

  get questionCount() { return this.#questionCount; }
  get timeLimitMinutes() { return this.#timeLimitMinutes; }

  acceptsSubmissions() { return this.#questionCount > 0; }
  displayType() { return 'Quiz'; }
}

module.exports = QuizPost;
