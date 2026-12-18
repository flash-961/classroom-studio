'use strict';

const mongoose = require('mongoose');

const rubricSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', index: true }, // null = personal library
    // criteria: [{ title, description, maxPoints, levels:[{name,points,description}] }]
    criteria: { type: Array, default: [] },
    scored: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Rubric', rubricSchema);
