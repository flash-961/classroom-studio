'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { generateWithAI } = require('../utils/quizGenerate');

const router = express.Router();
router.use(requireAuth);

// Teacher/admin helper: generate editable multiple-choice and true/false
// questions from a topic/prompt and/or uploaded text using the configured AI provider.
router.post('/generate', async (req, res) => {
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Teacher access required.' });
  }
  const { topic = '', text = '', count = 0, points = 1 } = req.body || {};
  if (!String(topic).trim() && !String(text).trim()) {
    return res.status(400).json({ error: 'Provide a topic or upload text/material first.' });
  }
  try {
    const result = await generateWithAI({ topic, text, count, points });
    res.json(result);
  } catch (err) {
    res.status(err.status || 502).json({ error: err.message || 'AI question generation failed.' });
  }
});

module.exports = router;
