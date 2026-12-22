'use strict';

const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema(
  {
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['student', 'teacher'], default: 'student' }, // teacher = co-teacher
    status: { type: String, enum: ['active', 'invited', 'removed'], default: 'active' },
    archived: { type: Boolean, default: false }, // per-user hide (Google Classroom "Archive" for a student)
    nickname: { type: String, trim: true, default: '' },
    joinedAt: { type: Date, default: Date.now },
    lastUsedAt: { type: Date }, // last time this user opened the class (drives recency sorting)
  },
  { timestamps: true }
);

enrollmentSchema.index({ class: 1, user: 1 }, { unique: true });
enrollmentSchema.index({ user: 1, status: 1 });
enrollmentSchema.index({ class: 1, role: 1, status: 1 });

module.exports = mongoose.model('Enrollment', enrollmentSchema);
