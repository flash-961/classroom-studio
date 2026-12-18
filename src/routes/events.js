'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { subscribe } = require('../utils/events');

const router = express.Router();

// GET /api/events?token=<jwt> — Server-Sent Events stream.
// EventSource cannot set an Authorization header, so the JWT is passed in the
// query string and mirrored to the Authorization header only for this route.
// Morgan skips logging this path so the token is never persisted.
router.get('/', (req, res, next) => {
  if (req.query.token && !req.headers.authorization) req.headers.authorization = `Bearer ${req.query.token}`;
  next();
}, requireAuth, (req, res) => {
  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);

  subscribe(req.user._id.toString(), res);

  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* connection gone; close handler cleans up */ }
  }, 25000);

  req.on('close', () => clearInterval(heartbeat));
});

module.exports = router;
