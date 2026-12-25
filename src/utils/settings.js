'use strict';

const { Setting } = require('../models');

// Defaults are used when a key has never been saved.
const DEFAULTS = {
  workspaceName: 'Classroom Studio',
  supportEmail: '',
  announcement: '', // shown as a banner to every signed-in user
  allowStudentRegistration: true,
  allowTeacherRegistration: true,
  allowClassJoining: true, // who can join classes with a join code
  allowedEmailDomains: '', // comma-separated; empty = any email domain may self-register
  quizAiApiKey: '',   // private; powers AI quiz question generation (OpenAI-compatible)
  quizAiBaseUrl: '',  // private; optional custom OpenAI-compatible endpoint
  quizAiModel: '',    // private; optional model name
};

// Keys that are safe to expose without authentication.
const PUBLIC_KEYS = ['workspaceName', 'announcement', 'allowStudentRegistration', 'allowTeacherRegistration', 'allowClassJoining', 'supportEmail', 'allowedEmailDomains'];

async function getSettings() {
  const rows = await Setting.find({}).lean();
  const stored = {};
  for (const r of rows) stored[r.key] = r.value;
  return { ...DEFAULTS, ...stored };
}

async function getPublicSettings() {
  const all = await getSettings();
  const out = {};
  for (const k of PUBLIC_KEYS) out[k] = all[k];
  return out;
}

// Only known keys are accepted; everything else is ignored.
async function updateSettings(patch) {
  const updates = [];
  for (const [key, value] of Object.entries(patch || {})) {
    if (!(key in DEFAULTS)) continue;
    let v = value;
    if (typeof DEFAULTS[key] === 'boolean') v = !!value;
    else if (key === 'announcement') v = String(value || '').slice(0, 500);
    else v = String(value || '').slice(0, key === 'quizAiApiKey' || key === 'quizAiBaseUrl' ? 300 : 200);
    updates.push(Setting.findOneAndUpdate({ key }, { key, value: v }, { upsert: true, new: true }));
  }
  await Promise.all(updates);
  return getSettings();
}

module.exports = { DEFAULTS, PUBLIC_KEYS, getSettings, getPublicSettings, updateSettings };
