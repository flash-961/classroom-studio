'use strict';

const mongoose = require('mongoose');

const guardianSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }, // student
    guardianName: { type: String, trim: true, default: '' },
    guardianEmail: { type: String, trim: true, lowercase: true, default: '' },
    canViewGrades: { type: Boolean, default: false }, // GC guardians can't see grades; we allow opt-in
    notifyDigest: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Guardian', guardianSchema);
