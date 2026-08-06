require('dotenv').config();

const defaultOrigin =
  process.env.NODE_ENV === 'production'
    ? 'https://ai-digital-identity-management.vercel.app'
    : 'http://localhost:5173';

const smtpPass = process.env.SMTP_PASS;
const isBrevoKey = typeof smtpPass === 'string' && smtpPass.startsWith('xkeysib-');

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:password@localhost:5432/ai_digital_identity',
  corsOrigin: (process.env.CORS_ORIGIN || defaultOrigin).split(',').map((s) => s.trim()),
  frontendUrl: process.env.FRONTEND_URL || defaultOrigin,

  autoSeed: process.env.AUTO_SEED !== 'false',
  seedOwnerPassword: process.env.SEED_OWNER_PASSWORD || 'Owner@12345',
  seedUserPassword: process.env.SEED_USER_PASSWORD || 'User@12345',

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    challengeSecret: process.env.JWT_CHALLENGE_SECRET,
    accessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
    refreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
    challengeExpires: process.env.JWT_CHALLENGE_EXPIRES || '10m',
  },

  smtp: {
    host: process.env.SMTP_HOST || (isBrevoKey ? 'smtp-relay.brevo.com' : 'smtp.gmail.com'),
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'AI Digital Identity <no-reply@system.io>',
    timeoutMs: parseInt(process.env.SMTP_TIMEOUT_MS || '8000', 10),
  },

  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN,
    phoneNumber: process.env.TWILIO_PHONE_NUMBER,
    enabled: process.env.SMS_ENABLED === 'true',
  },

  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY
      ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
      : undefined,
    databaseURL: process.env.FIREBASE_DATABASE_URL,
    enabled: process.env.PUSH_ENABLED === 'true',
  },

  security: {
    suspiciousIps: (process.env.SUSPICIOUS_IPS || '').split(',').map((s) => s.trim()).filter(Boolean),
    otpExpiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES || '5', 10),
    loginRateWindowMs: parseInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || '900000', 10),
    loginRateMax: parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '5', 10),
  },
};

module.exports = env;
