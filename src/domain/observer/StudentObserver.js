'use strict';

const Observer = require('./Observer');

/*
 * OBSERVER pattern - concrete observer for students.
 * Reacts to new classwork and returned grades.
 */
class StudentObserver extends Observer {
  update(event) {
    if (!this.wants(event)) return [];
    const link = event.link || '';

    if (event.type === 'classwork.published') {
      const kind = { assignment: 'an assignment', quiz: 'a quiz', material: 'material', question: 'a question', announcement: 'an announcement' }[event.classworkType] || 'an assignment';
      return [{
        user: this.account.id,
        type: 'classwork',
        title: `${event.actorName || 'Your teacher'} posted ${kind}: ${event.title}`,
        body: event.dueAt ? `Due ${new Date(event.dueAt).toLocaleString()}` : '',
        link,
        classId: event.classId,
      }];
    }

    if (event.type === 'grade.returned') {
      return [{
        user: this.account.id,
        type: 'grade',
        title: `Graded: ${event.title}`,
        body: event.points !== undefined && event.points !== null ? `${event.points}/${event.pointsPossible || 0}` : 'Feedback added',
        link,
        classId: event.classId,
      }];
    }

    return [];
  }
}

module.exports = StudentObserver;
