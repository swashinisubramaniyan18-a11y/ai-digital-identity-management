const { newDb } = require('pg-mem');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

async function runIntegration() {
  // ---- In-memory PostgreSQL ----
  const db = newDb();
  let schema = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');
  schema = schema.replace(/CREATE EXTENSION[^;]+;/g, '');
  await db.public.none(schema);

  const { Pool } = db.adapters.createPg();
  const pool = new Pool();

  // ---- Route the app's DB layer to pg-mem ----
  const dbConfig = require('../config/db');
  dbConfig.pool = pool;
  dbConfig.query = (text, params) => pool.query(text, params);

  process.env.JWT_ACCESS_SECRET = 'test_access_secret_0123456789abcdefghij';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_0123456789abcdefghij';
  process.env.JWT_CHALLENGE_SECRET = 'test_challenge_secret_0123456789abcdefghij';
  process.env.FRONTEND_URL = 'http://localhost:5173';

  const bcrypt = require('bcryptjs');
  const userModel = require('../models/userModel');
  const trustedDeviceModel = require('../models/trustedDeviceModel');

  // ---- Seed owner + user ----
  const ownerPw = await bcrypt.hash('Owner@12345', 12);
  const userPw = await bcrypt.hash('User@12345', 12);
  await userModel.create({ fullName: 'System Owner', email: 'owner@system.io', passwordHash: ownerPw, phone: '+15550000001' });
  await userModel.create({ fullName: 'Demo User', email: 'user@system.io', passwordHash: userPw, phone: '+15550000002' });
  await db.public.none("UPDATE users SET is_owner = TRUE, is_email_verified = TRUE WHERE email = 'owner@system.io'");
  await db.public.none("UPDATE users SET is_email_verified = TRUE WHERE email = 'user@system.io'");

  // ---- Build real Express app with real routes ----
  const express = require('express');
  const env = require('../config/env');
  env.security.loginRateMax = 100;
  env.security.suspiciousIps = [];

  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../routes/authRoutes'));
  app.use('/api/devices', require('../routes/deviceRoutes'));
  app.use('/api/approval', require('../routes/approvalRoutes'));
  app.use(require('../middleware/errorHandler').notFound);
  app.use(require('../middleware/errorHandler').errorHandler);

  const request = require('supertest');

  const uaChrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
  const uaFirefox = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:127.0) Gecko/20100101 Firefox/127.0';

  const crypto = require('crypto');
  async function bruteForceLatestOtp(userId) {
    const row = (await pool.query(
      'SELECT otp_hash FROM otp_codes WHERE user_id = $1 ORDER BY id DESC LIMIT 1',
      [userId]
    )).rows[0];
    if (!row) return null;
    for (let i = 0; i < 1000000; i++) {
      const code = String(i).padStart(6, '0');
      if (crypto.createHash('sha256').update(code).digest('hex') === row.otp_hash) return code;
    }
    return null;
  }

  // ============ TEST 1: register ============
  let res = await request(app)
    .post('/api/auth/register')
    .send({ fullName: 'New Person', email: 'new@test.io', password: 'Password123' });
  assert.strictEqual(res.status, 201, `register: ${JSON.stringify(res.body)}`);
  assert.ok(res.body.success, 'register success flag');
  console.log('PASS register (creates user, issues OTP)');

  // ============ TEST 2: invalid password -> 401 + failed history ============
  res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'user@system.io', password: 'WrongPass123', deviceToken: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' });
  assert.strictEqual(res.status, 401, 'wrong password rejected');
  const failed = (await db.public.query('SELECT * FROM login_history')).rows;
  assert.ok(failed.some((h) => h.status === 'failed'), 'failed attempt logged');
  console.log('PASS invalid password -> 401 + failed attempt logged');

  // ============ TEST 3: valid login on new device -> medium risk -> OTP ============
  res = await request(app)
    .post('/api/auth/login')
    .set('User-Agent', uaFirefox)
    .send({ email: 'user@system.io', password: 'User@12345', deviceToken: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' });
  assert.strictEqual(res.status, 200, `login: ${JSON.stringify(res.body)}`);
  assert.strictEqual(res.body.data.riskLevel, 'medium', `expected medium, got ${JSON.stringify(res.body.data)}`);
  assert.strictEqual(res.body.data.requires, 'otp');
  const otpChallenge = res.body.data.challengeToken;
  console.log('PASS new-device login -> medium risk -> OTP required');

  // ============ TEST 4: OTP verify -> JWT session ============
  const userRow = await userModel.findByEmail('user@system.io');
  const otpCode = await bruteForceLatestOtp(userRow.id);
  assert.ok(otpCode, 'brute-forced OTP from hash');
  res = await request(app)
    .post('/api/auth/verify-otp')
    .send({ challengeToken: otpChallenge, otp: otpCode });
  assert.strictEqual(res.status, 200, `otp verify: ${JSON.stringify(res.body)}`);
  assert.ok(res.body.data.accessToken, 'access token issued');
  assert.strictEqual(res.body.data.user.fullName, 'Demo User');
  const firstAccessToken = res.body.data.accessToken;
  console.log('PASS OTP verification -> JWT session issued');

  // ============ TEST 5: trusted device lowers risk next time ============
  await trustedDeviceModel.upsert({
    userId: userRow.id, deviceToken: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', deviceName: 'Mac', deviceType: 'Desktop',
    browser: 'Firefox', os: 'Mac OS', locationCity: 'New Delhi', locationCountry: 'IN',
  });

  res = await request(app)
    .post('/api/auth/login')
    .set('User-Agent', uaFirefox)
    .send({ email: 'user@system.io', password: 'User@12345', deviceToken: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' });
  assert.strictEqual(res.status, 200, `trusted login: ${JSON.stringify(res.body)}`);
  const trustedFactors = (res.body.data.riskFactors || []).map((f) => f.code);
  assert.ok(!trustedFactors.includes('NEW_DEVICE'), `NEW_DEVICE should be absent: ${JSON.stringify(res.body.data.riskFactors)}`);
  assert.ok(res.body.data.riskScore < 60, `trusted device should lower risk, got ${res.body.data.riskScore}`);
  console.log(`PASS trusted device reduces risk (score ${res.body.data.riskScore}, ${res.body.data.riskLevel})`);

  // ============ TEST 6: high risk -> MFA -> 3 wrong OTPs lock; correct OTP -> owner approval ============
  env.security.suspiciousIps = ['198.51.100.77'];

  res = await request(app)
    .post('/api/auth/login')
    .set('User-Agent', uaChrome)
    .send({ email: 'user@system.io', password: 'User@12345', deviceToken: 'cccccccccccccccccccccccccccccccc' })
    .set('X-Forwarded-For', '198.51.100.77');
  assert.strictEqual(res.status, 200, `high risk login: ${JSON.stringify(res.body)}`);
  assert.strictEqual(res.body.data.riskLevel, 'high', `expected high: ${JSON.stringify(res.body.data)}`);
  assert.strictEqual(res.body.data.requires, 'otp', `high risk should require MFA: ${JSON.stringify(res.body.data)}`);
  const highChallenge = res.body.data.challengeToken;
  console.log('PASS high-risk (suspicious IP) -> alert + MFA (OTP) required');

  // 3 wrong OTP attempts -> temporary 15-min lock (attempts 1,2 = 401; 3rd = 423)
  for (let i = 1; i <= 3; i++) {
    res = await request(app)
      .post('/api/auth/verify-otp')
      .send({ challengeToken: highChallenge, otp: '000000' });
    if (i < 3) {
      assert.strictEqual(res.status, 401, `wrong otp #${i}: ${JSON.stringify(res.body)}`);
    } else {
      assert.strictEqual(res.status, 423, `3rd wrong OTP should lock: ${JSON.stringify(res.body)}`);
    }
  }
  let approvalRows = (await db.public.query('SELECT * FROM approval_logs')).rows;
  assert.ok(!approvalRows.some((a) => a.status === 'pending'), 'no approval created by wrong OTPs');
  console.log('PASS high-risk 3 wrong OTPs -> account locked for 15 minutes (no approval created)');

  // Login is rejected while the account is locked
  res = await request(app)
    .post('/api/auth/login')
    .set('User-Agent', uaChrome)
    .send({ email: 'user@system.io', password: 'User@12345', deviceToken: 'cccccccccccccccccccccccccccccccc' })
    .set('X-Forwarded-For', '198.51.100.77');
  assert.strictEqual(res.status, 423, `login while locked: ${JSON.stringify(res.body)}`);
  console.log('PASS login rejected while account is locked');

  // Simulate the 15-minute lock passing, then correct OTP -> owner approval
  await userModel.resetFailedAttempts(userRow.id);
  res = await request(app)
    .post('/api/auth/login')
    .set('User-Agent', uaChrome)
    .send({ email: 'user@system.io', password: 'User@12345', deviceToken: 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee' })
    .set('X-Forwarded-For', '198.51.100.77');
  assert.strictEqual(res.status, 200, `high risk login 2: ${JSON.stringify(res.body)}`);
  assert.strictEqual(res.body.data.riskLevel, 'high', `expected high 2: ${JSON.stringify(res.body.data)}`);
  const highChallenge2 = res.body.data.challengeToken;
  const highOtp = await bruteForceLatestOtp(userRow.id);
  res = await request(app)
    .post('/api/auth/verify-otp')
    .send({ challengeToken: highChallenge2, otp: highOtp });
  assert.strictEqual(res.status, 200, `correct high otp: ${JSON.stringify(res.body)}`);
  assert.strictEqual(res.body.data.requires, 'approval', `correct OTP should ask owner: ${JSON.stringify(res.body)}`);

  const approvalRow = (await db.public.query("SELECT * FROM approval_logs WHERE status = 'pending'")).rows[0];
  assert.ok(approvalRow, 'approval request created after correct MFA');
  console.log('PASS high-risk correct OTP -> owner approval request created');

  // Owner logs in (brand new context -> medium risk -> OTP -> allowed)
  res = await request(app)
    .post('/api/auth/login')
    .set('User-Agent', uaChrome)
    .send({ email: 'owner@system.io', password: 'Owner@12345', deviceToken: 'dddddddddddddddddddddddddddddddd' });
  assert.strictEqual(res.status, 200, `owner login: ${JSON.stringify(res.body)}`);
  const ownerChallenge = res.body.data.challengeToken;
  const ownerRow = await userModel.findByEmail('owner@system.io');
  const ownerOtp = await bruteForceLatestOtp(ownerRow.id);
  res = await request(app)
    .post('/api/auth/verify-otp')
    .send({ challengeToken: ownerChallenge, otp: ownerOtp });
  assert.strictEqual(res.status, 200, `owner otp: ${JSON.stringify(res.body)}`);
  const ownerToken = res.body.data.accessToken;

  // Owner views pending + approves
  res = await request(app)
    .get('/api/approval/pending')
    .set('Authorization', `Bearer ${ownerToken}`);
  assert.strictEqual(res.status, 200, `pending list: ${JSON.stringify(res.body)}`);
  assert.ok(res.body.data.length >= 1, 'owner sees pending request');

  res = await request(app)
    .post(`/api/approval/${approvalRow.id}/decide`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ decision: 'approve', note: 'Seen user before' });
  assert.strictEqual(res.status, 200, `approve: ${JSON.stringify(res.body)}`);
  console.log('PASS owner approves request via dashboard');

  // User polls status -> JWT
  res = await request(app)
    .post('/api/auth/check-status')
    .send({ challengeToken: highChallenge2 });
  assert.strictEqual(res.status, 200, `check-status: ${JSON.stringify(res.body)}`);
  assert.strictEqual(res.body.data.status, 'approved');
  assert.ok(res.body.data.accessToken, 'JWT issued after approval');
  console.log('PASS check-status issues JWT after owner approval');

  // ============ TEST 7: low-risk -> PIN verification ============
  await userModel.update(userRow.id, { security_pin_hash: await bcrypt.hash('4321', 12) });
  res = await request(app)
    .post('/api/auth/login')
    .set('User-Agent', uaFirefox)
    .send({ email: 'user@system.io', password: 'User@12345', deviceToken: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' });
  assert.strictEqual(res.status, 200, `low risk login: ${JSON.stringify(res.body)}`);
  assert.strictEqual(res.body.data.requires, 'pin', `expected pin: ${JSON.stringify(res.body.data)}`);
  const pinChallenge = res.body.data.challengeToken;

  res = await request(app)
    .post('/api/auth/verify-pin')
    .send({ challengeToken: pinChallenge, pin: '0000' });
  assert.strictEqual(res.status, 401, 'wrong PIN rejected');

  res = await request(app)
    .post('/api/auth/verify-pin')
    .send({ challengeToken: pinChallenge, pin: '4321' });
  assert.strictEqual(res.status, 200, `pin verify: ${JSON.stringify(res.body)}`);
  assert.ok(res.body.data.accessToken, 'JWT after PIN');
  console.log('PASS low-risk -> security PIN verification -> JWT');

  // ============ TEST 8: protected endpoints + audit trail ============
  res = await request(app)
    .get('/api/devices')
    .set('Authorization', `Bearer ${firstAccessToken}`);
  assert.strictEqual(res.status, 200, `devices: ${JSON.stringify(res.body)}`);
  assert.ok(Array.isArray(res.body.data), 'devices list');

  const audits = (await db.public.query('SELECT * FROM audit_logs')).rows;
  const actions = audits.map((a) => a.action);
  assert.ok(actions.includes('LOGIN_ALLOWED_VIA_OTP'), 'audit: OTP login');
  assert.ok(actions.includes('APPROVAL_GRANTED'), 'audit: approval granted');
  assert.ok(actions.includes('LOGIN_ALLOWED_VIA_PIN'), 'audit: PIN login');
  assert.ok(actions.includes('LOGIN_FAILED'), 'audit: failed login');
  console.log('PASS audit trail captured (' + audits.length + ' events)');

  console.log('--- Integration tests: ALL PASS ---');
}

runIntegration().catch((err) => {
  console.error('INTEGRATION FAIL:', err);
  process.exit(1);
});
