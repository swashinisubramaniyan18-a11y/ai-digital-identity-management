const emailService = require('./emailService');
const smsService = require('./smsService');
const pushService = require('./pushService');
const notificationModel = require('../models/notificationModel');

/**
 * Orchestrates alerts across email / SMS / push channels.
 * Each channel fails gracefully when credentials are not configured.
 */
async function sendAlert({ user, type, subject, html, smsText, pushTitle, pushBody, deviceTokens }) {
  const prefs = user.notification_prefs || { email: true, sms: true, push: true };
  const results = {};

  if (prefs.email !== false) {
    results.email = await emailService.sendEmail({
      userId: user.id,
      to: user.email,
      subject,
      html,
      type,
    });
  }

  if (prefs.sms !== false && user.phone) {
    results.sms = await smsService.sendSms({
      userId: user.id,
      to: user.phone,
      body: smsText,
      type,
    });
  }

  if (prefs.push !== false) {
    results.push = await pushService.sendPush({
      userId: user.id,
      deviceTokens: deviceTokens || [],
      title: pushTitle || subject,
      body: pushBody || smsText,
      type,
    });
  }

  return results;
}

async function sendOtpChannels({ user, otpCode, purpose }) {
  const subject =
    purpose === 'login' ? 'Your AI Identity login code' : 'Your verification code';
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
      <h2 style="margin:0 0 8px">AI Digital Identity</h2>
      <p>Hi ${user.full_name},</p>
      <p>Your one-time code is:</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:6px;color:#2563eb;padding:12px;background:#eff6ff;border-radius:8px;text-align:center">${otpCode}</div>
      <p>This code expires in 5 minutes. Never share it with anyone.</p>
    </div>`;
  const smsText = `AI Identity: your ${purpose} code is ${otpCode}. Expires in 5 minutes. Do not share.`;

  return sendAlert({
    user,
    type: 'otp',
    subject,
    html,
    smsText,
    pushTitle: 'Login verification code',
    pushBody: `Your code is ${otpCode}`,
  });
}

module.exports = { sendAlert, sendOtpChannels };
