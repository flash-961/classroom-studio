'use strict';

const ClassPost = require('./ClassPost');

// A material: reference files/links, no submissions or points.
class MaterialPost extends ClassPost {
  #materialCount;

  constructor(payload = {}) {
    super({ ...payload, type: 'material', pointsPossible: 0 });
    this.#materialCount = Array.isArray(payload.materials) ? payload.materials.length : 0;
  }

  get materialCount() { return this.#materialCount; }

  acceptsSubmissions() { return false; }
  displayType() { return 'Material'; }
  maxScore() { return 0; }
}

module.exports = MaterialPost;
