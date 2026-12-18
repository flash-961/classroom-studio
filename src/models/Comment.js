'use strict';

const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true, index: true },
    classwork: { type: mongoose.Schema.Types.ObjectId, ref: 'Classwork', index: true },
    // scope: 'class' = stream/assignment class comment (visible to class); 'private' = 1:1 student↔teacher
    scope: { type: String, enum: ['class', 'private'], default: 'class', index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }, // for private threads, the student
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, default: '', maxlength: 10000 },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment' }, // threaded reply
    attachments: [{ name: String, url: String, upload: { type: mongoose.Schema.Types.ObjectId, ref: 'Upload' }, _id: false }],
    editedAt: { type: Date },
    deleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

commentSchema.index({ class: 1, classwork: 1, scope: 1 });
module.exports = mongoose.model('Comment', commentSchema);
