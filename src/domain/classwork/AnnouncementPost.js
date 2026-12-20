'use strict';

const ClassPost = require('./ClassPost');

// An announcement: a stream message, no submissions and no points.
class AnnouncementPost extends ClassPost {
  constructor(payload = {}) {
    super({ ...payload, type: 'announcement', pointsPossible: 0 });
  }

  acceptsSubmissions() { return false; }
  displayType() { return 'Announcement'; }
  maxScore() { return 0; }
}

module.exports = AnnouncementPost;
