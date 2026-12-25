'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { generateWithAI } = require('../utils/quizGenerate');

const router = express.Router();
router.use(requireAuth);

// Teacher/admin helper: generate editable multiple-choice questions from a
// topic name and/or uploaded text. Uses an AI provider if configured, otherwise
// deterministic local generation. Never stores anything by itself.
router.post('/generate', async (req, res) => {
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Teacher access required.' });
  }
  const { topic = '', text = '', count = 5, points = 1 } = req.body || {};
  if (!String(topic).trim() && !String(text).trim()) {
    return res.status(400).json({ error: 'Provide a topic or upload text/material first.' });
  }
  const result = await generateWithAI({ topic, text, count, points });
  res.json(result);
});

module.exports = router;
