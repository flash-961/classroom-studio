'use strict';

const mongoose = require('mongoose');

// A complaint/help request sent from Help & support and handled by admins.
const ticketSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    role: { type: String, default: '' },
    category: { type: String, enum: ['question', 'bug', 'account', 'class', 'other'], default: 'other', index: true },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, maxlength: 5000 },
    attachments: [{
      name: { type: String },
      upload: { type: mongoose.Schema.Types.ObjectId, ref: 'Upload' },
      mimeType: { type: String },
      size: { type: Number },
      _id: false,
    }],
    status: { type: String, enum: ['open', 'resolved'], default: 'open', index: true },
    reply: { type: String, default: '', maxlength: 5000 },
    repliedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    repliedAt: { type: Date },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

ticketSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('SupportTicket', ticketSchema);
