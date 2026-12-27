'use strict';

const mongoose = require('mongoose');

// Metadata for a file whose binary bytes live in MongoDB GridFS (bucket "files").
const uploadSchema = new mongoose.Schema(
  {
    gridFsId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true }, // GridFS files._id
    filename: { type: String, required: true },   // original filename (sanitized on download)
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
    uploader: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', index: true },
    context: { type: String, enum: ['material', 'submission', 'message', 'profile', 'classwork', 'assistant', 'other'], default: 'other' },
    sha256: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Upload', uploadSchema);
