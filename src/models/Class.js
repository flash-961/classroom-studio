'use strict';

const mongoose = require('mongoose');

const classSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    code: { type: String, trim: true, default: '' },        // course code, e.g. BIO 241
    section: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '', maxlength: 4000 },
    room: { type: String, trim: true, default: '' },
    color: { type: String, default: '#338F83' },
    joinCode: { type: String, trim: true, uppercase: true, index: true }, // students join with this
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }, // primary teacher
    archived: { type: Boolean, default: false },
    // Organization (Google Classroom has no class folders): a teacher-side label/folder.
    folder: { type: String, trim: true, default: '' },
    // Optional class schedule (human-readable); calendar entries are generated from classwork due dates.
    meetingInfo: { type: String, trim: true, default: '' },
    // Whether students can comment in the class stream.
    studentCommentsEnabled: { type: Boolean, default: true },
    // Grading (Google Classroom parity + extras)
    gradingScale: { type: String, default: 'points' }, // 'points' | 'percent' | 'letter' | 'custom'
    gradingCategories: [{ name: { type: String }, weight: { type: Number, default: 0 } }],
    gradingPeriods: [{ name: { type: String }, start: { type: Date }, end: { type: Date } }],
    commentBank: [{ label: { type: String }, text: { type: String } }], // reusable teacher feedback
    // no-Google standalone; student view toggle for teachers
    studentViewEnabled: { type: Boolean, default: true },
    // Soft delete ("trash") so classes can be restored (Google Classroom cannot restore deleted classes).
    trashed: { type: Boolean, default: false },
    trashedAt: { type: Date },
  },
  { timestamps: true }
);

// Generate a readable 6-char join code like "BIO-7K2".
classSchema.statics.generateJoinCode = async function generateJoinCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const body = Array.from({ length: 3 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    const digit = String(Math.floor(100 + Math.random() * 900));
    const code = `${body}-${digit}`;
    // eslint-disable-next-line no-await-in-loop
    const exists = await this.findOne({ joinCode: code }).lean();
    if (!exists) return code;
  }
  return `C-${Date.now().toString(36).toUpperCase().slice(-6)}`;
};

module.exports = mongoose.model('Class', classSchema);
