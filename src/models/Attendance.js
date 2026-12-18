'use strict';

const mongoose = require('mongoose');

const ATTENDANCE_STATUSES = ['present', 'absent', 'tardy', 'excused'];

const attendanceSchema = new mongoose.Schema(
  {
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    sessionDate: { type: Date, required: true, index: true }, // normalized to start-of-day UTC
    sessionLabel: { type: String, default: '' },
    takenBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    records: [
      {
        student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        status: { type: String, enum: ATTENDANCE_STATUSES, default: 'present' },
        note: { type: String, default: '' },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

attendanceSchema.index({ class: 1, sessionDate: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
module.exports.ATTENDANCE_STATUSES = ATTENDANCE_STATUSES;
