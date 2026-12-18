'use strict';

const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, default: 'info', index: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: '' }, // in-app deep link (Google Classroom notifications often lack a reliable deep link)
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class' },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
