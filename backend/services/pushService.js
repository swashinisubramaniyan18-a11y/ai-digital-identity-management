const env = require('../config/env');
const notificationModel = require('../models/notificationModel');

let app = null;

function getApp() {
  if (!env.firebase.enabled) return null;
  if (app) return app;
  try {
    const admin = require('firebase-admin');
    app = admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.firebase.projectId,
        clientEmail: env.firebase.clientEmail,
        privateKey: env.firebase.privateKey,
      }),
      databaseURL: env.firebase.databaseURL,
    });
  } catch (err) {
    console.error('[push] firebase init failed:', err.message);
    app = null;
  }
  return app;
}

async function sendPush({ userId, deviceTokens = [], title, body, type = 'alert' }) {
  const firebase = getApp();
  if (!firebase) {
    await notificationModel.create({
      userId,
      channel: 'push',
      type,
      subject: title,
      body,
      status: 'skipped_not_configured',
    });
    return null;
  }
  if (!deviceTokens || deviceTokens.length === 0) {
    await notificationModel.create({
      userId,
      channel: 'push',
      type,
      subject: title,
      body,
      status: 'skipped_no_device',
    });
    return null;
  }
  try {
    const sent = await firebase.messaging().sendEachForMulticast({
      tokens: deviceTokens,
      notification: { title, body },
      data: { type },
    });
    const successCount = sent.successCount || 0;
    await notificationModel.create({
      userId,
      channel: 'push',
      type,
      subject: title,
      body,
      status: successCount > 0 ? 'sent' : 'failed',
    });
    return { success: successCount > 0, successCount };
  } catch (err) {
    console.error('[push] send failed:', err.message);
    await notificationModel.create({
      userId,
      channel: 'push',
      type,
      subject: title,
      body,
      status: 'failed',
    });
    return { success: false, error: err.message };
  }
}

module.exports = { sendPush };
