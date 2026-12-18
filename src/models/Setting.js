'use strict';

const mongoose = require('mongoose');

// Workspace-level configuration, editable from the admin console.
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Setting', settingSchema);
