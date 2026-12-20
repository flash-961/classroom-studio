'use strict';

const Observer = require('./Observer');

/*
 * OBSERVER pattern - concrete observer for teachers.
 * Reacts to student submissions.
 */
class TeacherObserver extends Observer {
  update(event) {
    if (!this.wants(event)) return [];

    if (event.type === 'submission.created') {
      return [{
        user: this.account.id,
        type: 'submission',
        title: `${event.studentName || 'A student'} submitted ${event.title}`,
        body: event.late ? 'Late submission' : '',
        link: event.link || '',
        classId: event.classId,
      }];
    }

    return [];
  }
}

module.exports = TeacherObserver;
