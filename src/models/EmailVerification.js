'use strict';

const mongoose = require('mongoose');

// Pending signup awaiting an emailed 6-digit code. The account is not created
// until the code is verified.
const verificationSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    passwordHash: { type: String, required: true },
    role: { type: String, default: 'student' },
    school: { type: String, default: '' },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, index: true },
    lastSentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmailVerification', verificationSchema);
