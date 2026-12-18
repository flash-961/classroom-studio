'use strict';

const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema(
  {
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', index: true },
    title: { type: String, trim: true, default: '' },
    lastMessageAt: { type: Date, default: Date.now },
    lastMessagePreview: { type: String, default: '' },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, default: '', maxlength: 10000 },
    attachments: [
      {
        upload: { type: mongoose.Schema.Types.ObjectId, ref: 'Upload' },
        name: { type: String, required: true },
        mimeType: { type: String, default: 'application/octet-stream' },
        size: { type: Number, default: 0 },
        _id: false,
      },
    ],
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    // editing/deleting is supported (Google Classroom private comments cannot be edited/deleted)
    editedAt: { type: Date },
    deleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const Conversation = mongoose.model('Conversation', conversationSchema);
const Message = mongoose.model('Message', messageSchema);

module.exports = { Conversation, Message };
