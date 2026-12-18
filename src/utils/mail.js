'use strict';

const nodemailer = require('nodemailer');
const config = require('../config');

let transport = null;

function isConfigured() {
  return Boolean(config.smtp.host);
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

// Sends an email when SMTP is configured. Never throws: returns { sent }.
async function sendMail({ to, subject, text, html }) {
  if (!isConfigured()) {
    // eslint-disable-next-line no-console
    console.log(`[mail] SMTP not configured - not sending "${subject}" to ${to}`);
    return { sent: false, reason: 'smtp-not-configured' };
  }
  try {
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
