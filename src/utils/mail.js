'use strict';

const nodemailer = require('nodemailer');
const config = require('../config');

let transport = null;

// Split "Classroom Studio <no-reply@x.com>" into { name, email }.
function parseFrom(value) {
  const raw = String(value || '').trim();
  const m = raw.match(/^(.*)<(.+)>$/);
  if (m) return { name: m[1].trim().replace(/^"|"$/g, '') || 'Classroom Studio', email: m[2].trim() };
  return { name: 'Classroom Studio', email: raw || 'no-reply@classroom.local' };
}

function isConfigured() {
  return Boolean(config.mail.brevoApiKey || config.mail.resendApiKey || config.smtp.host);
}

function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure, // true for port 465
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
      // Fail fast: some hosts block outbound SMTP and would otherwise hang for minutes.
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transport;
}

// HTTPS email APIs work on hosts that block SMTP (e.g. Render).
async function sendViaApi({ to, subject, text, html }) {
  const from = parseFrom(config.smtp.from);

  if (config.mail.brevoApiKey) {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': config.mail.brevoApiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: from, to: [{ email: to }], subject, textContent: text, htmlContent: html,
      }),
    });
    if (!r.ok) throw new Error('Brevo API: ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return { provider: 'brevo' };
  }

  if (config.mail.resendApiKey) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + config.mail.resendApiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `${from.name} <${from.email}>`, to: [to], subject, text, html }),
    });
    if (!r.ok) throw new Error('Resend API: ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return { provider: 'resend' };
  }
  return null;
}

// Sends an email through the configured provider. Never throws: returns { sent }.
async function sendMail({ to, subject, text, html }) {
  if (!isConfigured()) {
    // eslint-disable-next-line no-console
    console.log(`[mail] No mail provider configured - not sending "${subject}" to ${to}`);
    return { sent: false, reason: 'mail-not-configured' };
  }
  try {
    if (config.mail.brevoApiKey || config.mail.resendApiKey) {
      const result = await sendViaApi({ to, subject, text, html });
      // eslint-disable-next-line no-console
      console.log(`[mail] sent "${subject}" to ${to} via ${result.provider} API`);
      return { sent: true, provider: result.provider };
    }
    const info = await getTransport().sendMail({ from: config.smtp.from, to, subject, text, html });
    // eslint-disable-next-line no-console
    console.log(`[mail] sent "${subject}" to ${to} | accepted: ${(info.accepted || []).join(',')} | rejected: ${(info.rejected || []).join(',')} | id: ${info.messageId}`);
    return { sent: true, messageId: info.messageId, accepted: info.accepted, rejected: info.rejected };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[mail] send failed:', err.message, err.response || '');
    return { sent: false, reason: 'send-failed' };
  }
}

module.exports = { isConfigured, sendMail };
