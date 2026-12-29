'use strict';

const mongoose = require('mongoose');

const fileRefSchema = new mongoose.Schema(
  {
    upload: { type: mongoose.Schema.Types.ObjectId, ref: 'Upload' },
    name: { type: String, required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
  },
  { _id: true }
);

const gradeHistorySchema = new mongoose.Schema(
  {
    points: { type: Number },
    feedback: { type: String, default: '' },
    gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
    action: { type: String, default: 'graded' }, // graded | returned | reclaimed | comment
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    classwork: { type: mongoose.Schema.Types.ObjectId, ref: 'Classwork', required: true, index: true },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // Content
    text: { type: String, default: '', maxlength: 50000 },
    links: [{ type: String }],
    files: [fileRefSchema],
    quizAnswers: [
      {
        questionId: { type: mongoose.Schema.Types.ObjectId },
        answerText: { type: String, default: '' },
        selectedOptionIds: [{ type: mongoose.Schema.Types.ObjectId }],
        correct: { type: Boolean },
        pointsAwarded: { type: Number, default: 0 },
        _id: false,
      },
    ],

    // Status lifecycle. Google Classroom muddles missing/excused; we keep explicit states.
    status: {
      type: String,
      enum: ['assigned', 'draft', 'submitted', 'returned', 'reclaimed', 'missing', 'excused', 'complete'],
      default: 'assigned',
      index: true,
    },
    quizStartedAt: { type: Date },
    // Server-generated per-student question set (includes answer keys; never sent to students).
    quizSnapshot: { type: mongoose.Schema.Types.Mixed },
    submittedAt: { type: Date },
    markedDoneAt: { type: Date }, // student marked a material as done
    late: { type: Boolean, default: false },
    excusedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    // Grading. draftPoints vs points mirrors Google Classroom; we expose both.
    grade: {
      draftPoints: { type: Number },
      points: { type: Number },
      pointsPossible: { type: Number },
      feedback: { type: String, default: '', maxlength: 10000 },
      privateNote: { type: String, default: '', maxlength: 10000 },
      gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      gradedAt: { type: Date },
      returnedAt: { type: Date },
      history: [gradeHistorySchema],
    },
  },
  { timestamps: true }
);

submissionSchema.index({ classwork: 1, student: 1 }, { unique: true });
submissionSchema.index({ student: 1, classwork: 1 });
submissionSchema.index({ student: 1, class: 1 });
submissionSchema.index({ class: 1, status: 1 });

module.exports = mongoose.model('Submission', submissionSchema);
