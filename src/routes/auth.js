'use strict';

const express = require('express');
const crypto = require('crypto');
const dns = require('dns').promises;
const rateLimit = require('express-rate-limit');
const { User, EmailVerification, PasswordReset } = require('../models');
const { signToken, requireAuth } = require('../middleware/auth');
const { array } = require('../middleware/upload');
const { storeUpload } = require('../utils/files');
const { getSettings } = require('../utils/settings');
const { sendMail } = require('../utils/mail');
const config = require('../config');

const router = express.Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 6;
const exposeDevCode = mailSent => process.env.NODE_ENV !== 'production'
  && (process.env.AUTH_DEV_CODE === '1' || !mailSent);

// Can this domain actually receive mail? MX record (or A fallback).
// Fails open when DNS itself is unavailable so signup is never blocked by it.
async function canReceiveMail(email) {
  const domain = String(email).toLowerCase().split('@').pop();
  if (!domain) return false;
  try {
    const mx = await dns.resolveMx(domain);
    return mx.length > 0;
  } catch (e) {
    if (e.code !== 'ENOTFOUND' && e.code !== 'ENODATA') return true; // DNS trouble: don't block
    try { return (await dns.resolve4(domain)).length > 0; } catch { return false; }
  }
}

// Shared signup validation: fields, role, workspace registration settings, domains, duplicates.
async function validateRegistration({ name, email, password, role }) {
  if (!name || !email || !password) return { error: 'name, email, and password are required.', status: 400 };
  if (!EMAIL_RE.test(email)) return { error: 'Invalid email address.', status: 400 };
  if (!(await canReceiveMail(email))) return { error: 'That email domain cannot receive mail. Check the address for typos.', status: 400 };
  if (String(password).length < 8) return { error: 'Password must be at least 8 characters.', status: 400 };
  const allowedRoles = ['student', 'teacher']; // admins are created by an admin; not self-service
  const finalRole = allowedRoles.includes(role) ? role : 'student';

  // Workspace admins can close self-registration per role and restrict email domains.
  const settings = await getSettings();
  if (finalRole === 'teacher' && !settings.allowTeacherRegistration) return { error: 'Teacher self-registration is disabled for this workspace.', status: 403 };
  if (finalRole === 'student' && !settings.allowStudentRegistration) return { error: 'Student self-registration is disabled for this workspace.', status: 403 };
  const domains = String(settings.allowedEmailDomains || '').split(',').map(d => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
  if (domains.length > 0) {
    const emailDomain = String(email).toLowerCase().split('@').pop();
    if (!domains.some(d => emailDomain === d || emailDomain.endsWith('.' + d))) {
      return { error: `Sign-up is limited to these email domains: ${domains.map(d => '@' + d).join(', ')}.`, status: 403 };
    }
  }
  const normalizedEmail = String(email).toLowerCase().trim();
  if (await User.findOne({ email: normalizedEmail })) return { error: 'An account with that email already exists. Try signing in instead.', status: 409 };
  return { finalRole, normalizedEmail };
}

function hashCode(email, code) {
  return crypto.createHash('sha256').update(email + ':' + String(code).trim()).digest('hex');
}
function newCode() {
  return String(crypto.randomInt(100000, 1000000));
}

// Emails the OTP. Returns { sent }; when SMTP is not configured nothing is sent
// and the caller falls back to showing the code in development.
async function sendCodeEmail(email, code) {
  return sendMail({
    to: email,
    // Unique subject (with the code) so inboxes don't collapse every code into
    // one thread and the code is visible from the message list.
    subject: `Classroom Studio verification code: ${code}`,
    text: `Your verification code is ${code}. It expires in 10 minutes. If you did not try to sign up, ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:460px;color:#18353d">
      <h2 style="margin:0 0 8px">Verify your email</h2>
      <p>Your Classroom Studio verification code is:</p>
      <p style="font-size:28px;letter-spacing:6px;font-weight:800;margin:12px 0">${code}</p>
      <p style="color:#71807d">It expires in 10 minutes. If you did not try to sign up, you can ignore this email.</p>
    </div>`,
  });
}

// Self-registration goes through /register/start + /register/verify so every
// account is email-verified. (Admins create accounts directly via /api/users.)

// POST /api/auth/register/start  -> creates a pending signup and "sends" a 6-digit code
router.post('/register/start', authLimiter, async (req, res) => {
  const { name, email, password, role = 'student', school = '' } = req.body || {};
  const v = await validateRegistration({ name, email, password, role });
  if (v.error) return res.status(v.status).json({ error: v.error });

  const passwordHash = await User.hashPassword(String(password));
  const code = newCode();
  const pending = await EmailVerification.findOneAndUpdate(
    { email: v.normalizedEmail },
    {
      email: v.normalizedEmail, name: String(name).trim(), passwordHash, role: v.finalRole, school: String(school).trim(),
      codeHash: hashCode(v.normalizedEmail, code), attempts: 0, expiresAt: new Date(Date.now() + CODE_TTL_MS), lastSentAt: new Date(),
    },
    { upsert: true, new: true }
  );

  const mail = await sendCodeEmail(pending.email, code);
  res.json({
    pending: true,
    email: pending.email,
    expiresInSeconds: CODE_TTL_MS / 1000,
    emailSent: mail.sent,
    mailError: mail.sent ? undefined : mail.reason,
    // Only expose the code when it could not be emailed (development fallback).
    devCode: exposeDevCode(mail.sent) ? code : undefined,
  });
});

// POST /api/auth/register/resend  { email } -> new code for a pending signup
router.post('/register/resend', authLimiter, async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'email is required.' });
  const normalizedEmail = String(email).toLowerCase().trim();
  const pending = await EmailVerification.findOne({ email: normalizedEmail });
  if (!pending) return res.status(400).json({ error: 'No pending signup for this email. Start again.' });
  const code = newCode();
  pending.codeHash = hashCode(normalizedEmail, code);
  pending.expiresAt = new Date(Date.now() + CODE_TTL_MS);
  pending.attempts = 0;
  pending.lastSentAt = new Date();
  await pending.save();
  const mail = await sendCodeEmail(normalizedEmail, code);
  res.json({
    pending: true,
    email: normalizedEmail,
    expiresInSeconds: CODE_TTL_MS / 1000,
    emailSent: mail.sent,
    devCode: exposeDevCode(mail.sent) ? code : undefined,
  });
});

// POST /api/auth/register/verify  { email, code }
router.post('/register/verify', authLimiter, async (req, res) => {
  const { email, code } = req.body || {};
  if (!email || !code) return res.status(400).json({ error: 'email and code are required.' });
  const normalizedEmail = String(email).toLowerCase().trim();
  const pending = await EmailVerification.findOne({ email: normalizedEmail });
  if (!pending) return res.status(400).json({ error: 'No pending signup for this email. Start again.' });
  if (pending.expiresAt < new Date()) { await pending.deleteOne(); return res.status(400).json({ error: 'That code expired. Start the signup again.' }); }
  if (pending.attempts >= MAX_ATTEMPTS) { await pending.deleteOne(); return res.status(400).json({ error: 'Too many attempts. Start the signup again.' }); }
  if (hashCode(normalizedEmail, code) !== pending.codeHash) {
    pending.attempts += 1;
    await pending.save();
    return res.status(400).json({ error: 'Incorrect code. Check the 6 digits and try again.' });
  }
  if (await User.findOne({ email: normalizedEmail })) { await pending.deleteOne(); return res.status(409).json({ error: 'An account with that email already exists.' }); }

  const user = await User.create({ name: pending.name, email: normalizedEmail, passwordHash: pending.passwordHash, role: pending.role, school: pending.school });
  await pending.deleteOne();
  const token = signToken(user);
  res.status(201).json({ token, user: user.toPublic() });
});

// POST /api/auth/google  { code, redirectUri } -> sign in (or create an account) with Google
router.post('/google', authLimiter, async (req, res) => {
  const { code, redirectUri, role } = req.body || {};
  if (!code) return res.status(400).json({ error: 'Google authorization code is required.' });
  if (!config.google.clientId || !config.google.clientSecret) return res.status(400).json({ error: 'Google sign-in is not configured for this workspace.' });
  try {
    // Exchange the one-time code for Google tokens.
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: String(redirectUri || ''),
        grant_type: 'authorization_code',
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.access_token) return res.status(400).json({ error: 'Google sign-in failed. Please try again.' });

    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { authorization: 'Bearer ' + tokens.access_token } });
    const info = await infoRes.json();
    if (!infoRes.ok || !info.email) return res.status(400).json({ error: 'Could not read your Google account.' });
    if (info.email_verified === false) return res.status(400).json({ error: 'Your Google email is not verified.' });

    const normalizedEmail = String(info.email).toLowerCase().trim();
    let user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      // Don't create accounts silently on sign-in: the person must pick a role
      // first (the signup screen passes it through the OAuth state).
      const wantedRole = ['student', 'teacher'].includes(role) ? role : '';
      if (!wantedRole) {
        return res.status(409).json({
          error: 'No account exists for this Google email yet. Choose a role and sign up first.',
          needsSignup: true, email: normalizedEmail, name: info.name || '',
        });
      }
      // A brand-new account still respects the workspace registration rules.
      const v = await validateRegistration({ name: info.name || normalizedEmail, email: normalizedEmail, password: crypto.randomBytes(16).toString('hex'), role: wantedRole });
      if (v.error) return res.status(v.status).json({ error: v.error });
      user = await User.create({
        name: String(info.name || normalizedEmail).trim(),
        email: normalizedEmail,
        // Google-created accounts do not have a user-known password yet.
        // They can set one later via "Forgot password".
        passwordHash: await User.hashPassword(crypto.randomBytes(24).toString('hex')),
        role: v.finalRole,
        googleLinked: true,
        hasLocalPassword: false,
      });
    }
    if (!user.active) return res.status(403).json({ error: 'Account is inactive.' });
    user.lastLoginAt = new Date();
    if (!user.googleLinked) user.googleLinked = true;
    await user.save();
    return res.json({ token: signToken(user), user: user.toPublic() });
  } catch {
    return res.status(500).json({ error: 'Google sign-in failed.' });
  }
});

// POST /api/auth/google-drive-token  { code, redirectUri } -> short-lived Drive access token
// (the signed-in user authorized the drive.file scope on Google's consent screen).
router.post('/google-drive-token', requireAuth, async (req, res) => {
  const { code, redirectUri } = req.body || {};
  if (!code) return res.status(400).json({ error: 'Google authorization code is required.' });
  if (!config.google.clientId || !config.google.clientSecret) return res.status(400).json({ error: 'Google Drive is not configured for this workspace.' });
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: String(redirectUri || ''),
        grant_type: 'authorization_code',
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.access_token) return res.status(400).json({ error: 'Google Drive authorization failed. Please try again.' });
    return res.json({ access_token: tokens.access_token, expires_in: tokens.expires_in || 3600 });
  } catch {
    return res.status(500).json({ error: 'Google Drive authorization failed.' });
  }
});

// POST /api/auth/login  { email, password }
router.post('/login', authLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+passwordHash');
  if (!user) {
    return res.status(401).json({ error: 'No account found with this email. Please sign up first.' });
  }

  const passwordOk = await user.verifyPassword(String(password));
  if (!passwordOk) {
    if (user.googleLinked && !user.hasLocalPassword) {
      return res.status(401).json({
        error: 'This account uses Google sign-in. Click "Continue with Google", or use "Forgot password" to set a password for email login.',
      });
    }
    if (user.googleLinked) {
      return res.status(401).json({
        error: 'Incorrect password. If you usually sign in with Google, use "Continue with Google" or "Forgot password" to reset it.',
      });
    }
    return res.status(401).json({ error: 'Incorrect password. Please try again, or use "Forgot password".' });
  }
  if (!user.active) return res.status(403).json({ error: 'Account is inactive.' });

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken(user);
  res.json({ token, user: user.toPublic() });
});

// POST /api/auth/forgot-password  { email } -> emails a 6-digit reset code
router.post('/forgot-password', authLimiter, async (req, res) => {
  const email = String((req.body || {}).email || '').toLowerCase().trim();
  if (!email) return res.status(400).json({ error: 'email is required.' });
  const user = await User.findOne({ email });
  // Nothing is sent for an unknown address - the client tells the user instead of
  // silently moving on to the code step.
  if (!user || !user.active) return res.json({ ok: true, sent: false });
  const code = newCode();
  await PasswordReset.findOneAndUpdate(
    { user: user._id },
    { user: user._id, email, codeHash: hashCode(email, code), attempts: 0, expiresAt: new Date(Date.now() + CODE_TTL_MS), lastSentAt: new Date() },
    { upsert: true, new: true }
  );
  let mail = { sent: false };
  try {
    mail = await sendMail({
      to: email,
      subject: `Classroom Studio password reset code: ${code}`,
      text: `Your password reset code is ${code}. It expires in 10 minutes. If you did not ask for this, ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:460px;color:#18353d">
        <h2 style="margin:0 0 8px">Reset your password</h2>
        <p>Your Classroom Studio reset code is:</p>
        <p style="font-size:28px;letter-spacing:6px;font-weight:800;margin:12px 0">${code}</p>
        <p style="color:#71807d">It expires in 10 minutes. If you did not ask for this, you can ignore this email.</p>
      </div>`,
    });
  } catch { /* fall through to the dev fallback */ }
  return res.json({ ok: true, sent: !!mail.sent, devCode: exposeDevCode(mail.sent) ? code : undefined });
});

// POST /api/auth/reset-password  { email, code, newPassword }
router.post('/reset-password', authLimiter, async (req, res) => {
  const { email: rawEmail, code, newPassword } = req.body || {};
  const email = String(rawEmail || '').toLowerCase().trim();
  if (!email || !code || !newPassword) return res.status(400).json({ error: 'email, code and newPassword are required.' });
  if (String(newPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  const user = await User.findOne({ email });
  const reset = user && await PasswordReset.findOne({ user: user._id });
  if (!user || !reset || reset.expiresAt < new Date()) return res.status(400).json({ error: 'That reset code is invalid or expired. Request a new one.' });
  if (reset.attempts >= 5) return res.status(429).json({ error: 'Too many attempts. Request a new code.' });
  if (reset.codeHash !== hashCode(email, code)) {
    reset.attempts += 1;
    await reset.save();
    return res.status(400).json({ error: 'That reset code is incorrect.' });
  }
  user.passwordHash = await User.hashPassword(String(newPassword));
  user.hasLocalPassword = true;
  user.tokenVersion = (user.tokenVersion || 0) + 1; // sign out every old session
  await user.save();
  await PasswordReset.deleteOne({ _id: reset._id });
  res.json({ ok: true });
});

// POST /api/auth/logout  (stateless JWT; client discards token. Provided for symmetry.)
router.post('/logout', (req, res) => res.json({ ok: true }));

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user.toPublic() });
});

// PATCH /api/auth/me  { name?, school?, bio?, avatarColor? }
router.patch('/me', requireAuth, async (req, res) => {
  const { name, school, bio, avatarColor } = req.body || {};
  const user = req.user;
  if (name !== undefined) user.name = String(name).trim().slice(0, 120);
  if (school !== undefined) user.school = String(school).trim();
  if (bio !== undefined) user.bio = String(bio).trim().slice(0, 500);
  if (avatarColor !== undefined) user.avatarColor = String(avatarColor).trim();
  await user.save();
  res.json({ user: user.toPublic() });
});

// POST /api/auth/me/avatar  (multipart "files", one image up to 2 MB)
router.post('/me/avatar', requireAuth, array('files', 1), async (req, res) => {
  const file = (req.files || [])[0];
  if (!file) return res.status(400).json({ error: 'No image uploaded.' });
  if (!/^image\//.test(file.mimetype)) return res.status(400).json({ error: 'Profile photo must be an image (PNG, JPG, WebP…).' });
  if (file.size > 2 * 1024 * 1024) return res.status(400).json({ error: 'Profile photo must be 2 MB or smaller.' });
  const upload = await storeUpload({ buffer: file.buffer, filename: file.originalname, mimeType: file.mimetype, uploader: req.user._id, context: 'profile' });
  const user = req.user;
  user.avatarUpload = upload._id;
  await user.save();
  res.json({ user: user.toPublic() });
});

// DELETE /api/auth/me/avatar
router.delete('/me/avatar', requireAuth, async (req, res) => {
  const user = req.user;
  user.avatarUpload = undefined;
  await user.save();
  res.json({ user: user.toPublic() });
});

// POST /api/auth/change-password  { currentPassword, newPassword }
router.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword) return res.status(400).json({ error: 'New password is required.' });
  if (String(newPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });

  const user = await User.findById(req.user._id).select('+passwordHash');
  if (user.hasLocalPassword) {
    if (!currentPassword) return res.status(400).json({ error: 'Current password is required.' });
    if (!(await user.verifyPassword(String(currentPassword)))) return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  // Google-only accounts can set a password for the first time here.
  user.passwordHash = await User.hashPassword(String(newPassword));
  user.hasLocalPassword = true;
  await user.save();
  res.json({ ok: true });
});

// POST /api/auth/logout-all  -> ends every session of this account (all devices).
router.post('/logout-all', requireAuth, async (req, res) => {
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  res.json({ ok: true });
});

module.exports = router;
