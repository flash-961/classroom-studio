'use strict';

const mongoose = require('mongoose');

const prefSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    // per-type in-app toggles
    types: { type: Map, of: Boolean, default: {} },
    email: { type: Boolean, default: false }, // email each notification (requires SMTP)
    digest: { type: Boolean, default: true }, // batch into one daily summary email
    lastDigestAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('NotificationPreference', prefSchema);
