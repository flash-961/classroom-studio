'use strict';

const mongoose = require('mongoose');

// A student asks for more time on an assignment; a teacher approves or denies.
// An approved request overrides the classwork due date for that student only.
const extensionRequestSchema = new mongoose.Schema(
  {
    classwork: { type: mongoose.Schema.Types.ObjectId, ref: 'Classwork', required: true, index: true },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, default: '', maxlength: 2000 },
    requestedDueAt: { type: Date },
    status: { type: String, enum: ['pending', 'approved', 'denied'], default: 'pending', index: true },
    extendedDueAt: { type: Date },
    teacherNote: { type: String, default: '', maxlength: 2000 },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
  },
  { timestamps: true }
);

extensionRequestSchema.index({ classwork: 1, student: 1, status: 1 });

// The due date that actually applies to a student: an approved extension wins
// when it is later than the classwork due date.
extensionRequestSchema.statics.effectiveDueAt = async function effectiveDueAt(classworkId, studentId, dueAt) {
  const ext = await this.findOne({ classwork: classworkId, student: studentId, status: 'approved' })
    .sort({ decidedAt: -1 }).select('extendedDueAt').lean();
  if (ext && ext.extendedDueAt && (!dueAt || ext.extendedDueAt > dueAt)) return ext.extendedDueAt;
  return dueAt || null;
};

module.exports = mongoose.model('ExtensionRequest', extensionRequestSchema);
