'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const { User } = require('../models');

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, tv: user.tokenVersion || 0 },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

// Pull token from Authorization: Bearer <token> or a `token` cookie.
function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.cookies && req.cookies.token) return req.cookies.token;
  // Same-origin <img>/<iframe>/download requests authenticate with a cookie.
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.match(/(?:^|;\s*)cs\.auth=([^;]+)/);
  if (match) { try { return decodeURIComponent(match[1]); } catch { return match[1]; } }
  return null;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) return res.status(401).json({ error: 'Authentication required.' });
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token.' });
    }
    const user = await User.findById(payload.sub);
    if (!user || !user.active) return res.status(401).json({ error: 'Account not found or inactive.' });
    // Sessions signed out from another device carry an old token version.
    if ((payload.tv || 0) !== (user.tokenVersion || 0)) return res.status(401).json({ error: 'Session ended. Please sign in again.' });
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

// Optional auth: attach user if a valid token is present, but don't block.
async function optionalAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (token) {
      try {
        const payload = jwt.verify(token, config.jwtSecret);
        const user = await User.findById(payload.sub);
        if (user && user.active && (payload.tv || 0) === (user.tokenVersion || 0)) req.user = user;
      } catch { /* ignore */ }
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: `Requires role: ${roles.join(' or ')}.` });
    return next();
  };
}

module.exports = { signToken, requireAuth, optionalAuth, requireRole };
