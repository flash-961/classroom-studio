'use strict';

module.exports = {
  User: require('./User'),
  Class: require('./Class'),
  Enrollment: require('./Enrollment'),
  Classwork: require('./Classwork'),
  Submission: require('./Submission'),
  Upload: require('./Upload'),
  Attendance: require('./Attendance'),
  Conversation: require('./Message').Conversation,
  Message: require('./Message').Message,
  Notification: require('./Notification'),
  Comment: require('./Comment'),
  Group: require('./Group'),
  AuditLog: require('./AuditLog'),
  Rubric: require('./Rubric'),
  ExtensionRequest: require('./ExtensionRequest'),
  NotificationPreference: require('./NotificationPreference'),
  Setting: require('./Setting'),
  EmailVerification: require('./EmailVerification'),
  SupportTicket: require('./SupportTicket'),
};
