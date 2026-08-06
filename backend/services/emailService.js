const nodemailer = require('nodemailer');
const env = require('../config/env');
const notificationModel = require('../models/notificationModel');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!env.smtp.user || !env.smtp.pass) {
    console.warn('[email] SMTP credentials not configured; email delivery disabled.');
    return null;
  }
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
    connectionTimeout: env.smtp.timeoutMs,
    greetingTimeout: env.smtp.timeoutMs,
    socketTimeout: env.smtp.timeoutMs,
  });
  return transporter;
}

async function sendEmail({ userId, to, subject, html, type = 'info' }) {
  const t = getTransporter();
  if (!t) {
    await notificationModel.create({
      userId,
      channel: 'email',
      type,
      subject,
      body: html,
      status: 'skipped_no_smtp',
    });
    return null;
  }
  try {
    await t.sendMail({ from: env.smtp.from, to, subject, html });
    await notificationModel.create({ userId, channel: 'email', type, subject, body: html });
    return { success: true };
  } catch (err) {
    console.error('[email] send failed:', err.message);
    await notificationModel.create({
      userId,
      channel: 'email',
      type,
      subject,
      body: html,
      status: 'failed',
    });
    return { success: false, error: err.message };
  }
}

module.exports = { sendEmail };
