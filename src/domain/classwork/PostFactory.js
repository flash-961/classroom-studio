'use strict';

const AssignmentPost = require('./AssignmentPost');
const QuizPost = require('./QuizPost');
const MaterialPost = require('./MaterialPost');
const QuestionPost = require('./QuestionPost');
const AnnouncementPost = require('./AnnouncementPost');

/*
 * FACTORY pattern: the rest of the app asks for a post by type and never
 * needs to know which concrete class is instantiated.
 */
class PostFactory {
  static #registry = new Map();

  static register(type, Ctor) {
    PostFactory.#registry.set(String(type), Ctor);
    return PostFactory;
  }

  static create(type, payload = {}) {
    const Ctor = PostFactory.#registry.get(String(type));
    if (!Ctor) throw new Error(`Unknown classwork type: ${type}`);
    return new Ctor(payload);
  }

  static types() {
    return [...PostFactory.#registry.keys()];
  }
}

PostFactory
  .register('assignment', AssignmentPost)
  .register('quiz', QuizPost)
  .register('material', MaterialPost)
  .register('question', QuestionPost)
  .register('announcement', AnnouncementPost);

module.exports = PostFactory;
