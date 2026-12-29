'use strict';

const mongoose = require('mongoose');

const fileRefSchema = new mongoose.Schema(
  {
    upload: { type: mongoose.Schema.Types.ObjectId, ref: 'Upload' },
    name: { type: String, required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
    kind: { type: String, enum: ['file', 'link'], default: 'file' },
    url: { type: String, default: '' }, // for kind=link
  },
  { _id: true }
);

const quizOptionSchema = new mongoose.Schema({ text: { type: String, required: true }, correct: { type: Boolean, default: false } }, { _id: true });
const quizQuestionSchema = new mongoose.Schema(
  {
    prompt: { type: String, required: true },
    type: { type: String, enum: ['multiple_choice', 'true_false'], default: 'multiple_choice' },
    points: { type: Number, default: 1 },
    options: [quizOptionSchema],        // multiple_choice / true_false
    explanation: { type: String, default: '' },
  },
  { _id: true }
);

const classworkSchema = new mongoose.Schema(
  {
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    type: { type: String, enum: ['assignment', 'material', 'quiz', 'question', 'announcement'], default: 'assignment', index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 20000 },
    topic: { type: String, trim: true, default: '' },
    materials: [fileRefSchema],

    // Assignment specifics
    dueAt: { type: Date },
    pointsPossible: { type: Number, default: 0, min: 0 },
    allowLate: { type: Boolean, default: true },
    latePenaltyPercent: { type: Number, default: 0, min: 0, max: 100 }, // per-unit cut applied to late grades (Strategy)
    latePenaltyUnit: { type: String, enum: ['hour', 'day', 'week'], default: 'day' }, // what a "unit" is for the penalty
    closeSubmissionsAt: { type: Date }, // disable submissions after this time (Google Classroom has no API for this)
    assignedTo: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // empty = all students
    assignedGroups: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Group' }], // group assignments
    state: { type: String, enum: ['draft', 'scheduled', 'published'], default: 'published', index: true },
    scheduledAt: { type: Date },

    // Grading
    gradingCategory: { type: String, trim: true, default: 'Uncategorized' },

    // Quiz specifics (native quiz engine; Google Classroom defers to Google Forms)
    quiz: {
      shuffleQuestions: { type: Boolean, default: true },
      shuffleOptions: { type: Boolean, default: true },
      timeLimitMinutes: { type: Number, default: 0 }, // 0 = no per-student timer
      questionCount: { type: Number, default: 0 },    // 0 = use all questions
      questions: [quizQuestionSchema],
    },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    trashed: { type: Boolean, default: false }, // restore support
    trashedAt: { type: Date },
  },
  { timestamps: true }
);

classworkSchema.index({ class: 1, dueAt: 1 });
classworkSchema.index({ class: 1, state: 1 });
classworkSchema.index({ class: 1, state: 1, trashed: 1, dueAt: 1 });

module.exports = mongoose.model('Classwork', classworkSchema);
