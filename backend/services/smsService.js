const env = require('../config/env');
const notificationModel = require('../models/notificationModel');

let twilioClient = null;

function getClient() {
  if (!env.twilio.enabled || !env.twilio.accountSid || !env.twilio.authToken) {
    return null;
  }
  if (!twilioClient) {
    const twilio = require('twilio');
    twilioClient = twilio(env.twilio.accountSid, env.twilio.authToken);
  }
  return twilioClient;
}

async function sendSms({ userId, to, body, type = 'alert' }) {
  const client = getClient();
  if (!client) {
    await notificationModel.create({
      userId,
      channel: 'sms',
      type,
      subject: 'SMS',
      body,
      status: 'skipped_not_configured',
    });
    return null;
  }
  try {
    await client.messages.create({
      body,
      from: env.twilio.phoneNumber,
      to,
    });
    await notificationModel.create({ userId, channel: 'sms', type, subject: 'SMS', body });
    return { success: true };
  } catch (err) {
    console.error('[sms] send failed:', err.message);
    await notificationModel.create({
      userId,
      channel: 'sms',
      type,
      subject: 'SMS',
      body,
      status: 'failed',
    });
    return { success: false, error: err.message };
  }
}

module.exports = { sendSms };
