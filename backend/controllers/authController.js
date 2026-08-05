const bcrypt = require('bcryptjs');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const userModel = require('../models/userModel');
const loginHistoryModel = require('../models/loginHistoryModel');
const riskReportModel = require('../models/riskReportModel');
const approvalLogModel = require('../models/approvalLogModel');
const trustedDeviceModel = require('../models/trustedDeviceModel');
const { signAccessToken, signRefreshToken, signChallengeToken, verifyChallengeToken, verifyRefreshToken } = require('../services/jwtService');
const revokedTokenModel = require('../models/revokedTokenModel');
const { collectContext } = require('../services/contextService');
const { getLocation, isSuspiciousIp } = require('../services/locationService');
const { evaluateRisk } = require('../services/riskEngineService');
const { loadTrustState, rememberTrustedDevice, isNewDevice, normalizeDeviceToken } = require('../services/deviceService');
const { issueOtp, verifyOtp } = require('../services/otpService');
const totpService = require('../services/totpService');
const { sendAlert, sendOtpChannels } = require('../services/notificationService');
const { recordAlert } = require('../services/alertService');
const auditService = require('../services/auditService');

function recordAlertSafe(payload) {
  return recordAlert(payload).catch((err) => {
    console.error('[alerts] failed to persist security alert:', err.message);
  });
}

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isOwner: user.is_owner,
    accountStatus: user.account_status,
    isEmailVerified: user.is_email_verified,
    isPhoneVerified: user.is_phone_verified,
    totpEnabled: user.totp_enabled,
    notificationPrefs: user.notification_prefs,
    createdAt: user.created_at,
  };
}

function buildSession(user) {
  return {
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
    user: publicUser(user),
  };
}

async function finalizeLogin(user, loginHistoryId, context) {
  const session = buildSession(user);
  const sessionToken = session.accessToken;

  await loginHistoryModel.updateStatus(loginHistoryId, {
    status: 'success',
    session_token: sessionToken,
  });
  await userModel.resetFailedAttempts(user.id);

  const known = await trustedDeviceModel.findByToken(user.id, context.deviceToken);
  if (!known && context.deviceToken) {
    await rememberTrustedDevice(user.id, context, []);
  } else if (known) {
    await trustedDeviceModel.updateBiometric(known.id, user.id, known.biometric_enrolled);
  }

  await auditService.log(null, {
    userId: user.id,
    action: 'LOGIN_SUCCESS',
    entity: 'login_history',
    entityId: loginHistoryId,
    details: { riskLevel: context.riskLevel || context.risk_level, ip: context.ipAddress || context.ip_address },
  });

  const locationCity = context.locationCity || context.location_city;
  const locationCountry = context.locationCountry || context.location_country;
  const deviceType = context.deviceType || context.device_type;

  recordAlertSafe({
    userId: user.id,
    loginHistoryId,
    type: 'successful_login',
    severity: 'low',
    title: 'Successful sign-in',
    message: `Signed in from ${deviceType || 'an unknown device'}${locationCity ? ` in ${locationCity}, ${locationCountry}` : ''}.`,
    context,
    riskScore: context.riskScore || context.risk_score,
  });

  return session;
}

// ---------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------
const register = asyncHandler(async (req, res, next) => {
  const { fullName, email, password, phone } = req.body;

  if (!fullName || !email || !password) {
    return next(new AppError('fullName, email and password are required', 400, 'VALIDATION'));
  }
  if (password.length < 8) {
    return next(new AppError('Password must be at least 8 characters', 400, 'VALIDATION'));
  }

  const existing = await userModel.findByEmail(email.toLowerCase());
  if (existing) {
    return next(new AppError('An account with this email already exists', 409, 'EMAIL_TAKEN'));
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await userModel.create({
    fullName: fullName.trim(),
    email: email.toLowerCase(),
    passwordHash,
    phone,
  });

  const otpCode = await issueOtp(user.id, 'registration', 'email');
  await sendOtpChannels({ user, otpCode, purpose: 'registration' });

  await auditService.log(req, {
    userId: user.id,
    action: 'USER_REGISTERED',
    entity: 'user',
    entityId: user.id,
  });

  return success(
    res,
    { userId: user.id, email: user.email },
    'Registration successful. Check your email for a verification code.',
    201
  );
});

// ---------------------------------------------------------------
// POST /api/auth/verify-registration
// ---------------------------------------------------------------
const verifyRegistration = asyncHandler(async (req, res, next) => {
  const { email, otp } = req.body;
  const user = await userModel.findByEmail((email || '').toLowerCase());
  if (!user) return next(new AppError('Account not found', 404, 'NOT_FOUND'));

  await verifyOtp(user.id, otp, 'registration');
  await userModel.update(user.id, { is_email_verified: true });

  await auditService.log(req, { userId: user.id, action: 'EMAIL_VERIFIED', entity: 'user', entityId: user.id });
  return success(res, null, 'Email verified. You can now sign in.');
});

// ---------------------------------------------------------------
// POST /api/auth/login   (full AI risk flow)
// ---------------------------------------------------------------
const login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return next(new AppError('Email and password are required', 400, 'VALIDATION'));
  }

  const user = await userModel.findByEmail(email.toLowerCase());
  if (!user) {
    return next(new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS'));
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return next(new AppError('Account temporarily locked due to multiple failures', 423, 'ACCOUNT_LOCKED'));
  }
  if (user.account_status === 'blocked') {
    return next(new AppError('Account is blocked', 403, 'ACCOUNT_BLOCKED'));
  }

  const passwordOk = await bcrypt.compare(password, user.password_hash);
  if (!passwordOk) {
    const failContext = collectContext(req, req.body);
    await userModel.recordFailedAttempt(user.id);
    const failLogin = await loginHistoryModel.create({
      userId: user.id,
      ...failContext,
      ...getLocation(failContext.ipAddress),
      riskScore: 100,
      riskLevel: 'high',
      status: 'failed',
      failureReason: 'Invalid password',
    });
    await auditService.log(req, {
      userId: user.id,
      action: 'LOGIN_FAILED',
      entity: 'user',
      entityId: user.id,
      details: { reason: 'invalid_password' },
    });
    recordAlertSafe({
      userId: user.id,
      loginHistoryId: failLogin.id,
      type: 'failed_login',
      severity: 'medium',
      title: 'Failed sign-in attempt',
      message: `An invalid password was entered from ${failContext.deviceType || 'an unknown device'}${failContext.locationCity ? ` in ${failContext.locationCity}, ${failContext.locationCountry}` : ''}.`,
      context: failContext,
      riskScore: 100,
    });
    return next(new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS'));
  }

  if (!user.is_email_verified) {
    return next(new AppError('Please verify your email before logging in', 403, 'EMAIL_NOT_VERIFIED'));
  }

  // ---- 1. Collect login context ----
  const context = collectContext(req, req.body);
  const location = getLocation(context.ipAddress);
  Object.assign(context, {
    locationCity: location.city,
    locationCountry: location.country,
    locationLat: location.lat,
    locationLng: location.lng,
  });

  // ---- 2. Gather behaviour data ----
  const history = await loginHistoryModel.recentSuccessful(user.id, 10);
  const trusted = await loadTrustState(user.id, context, history);
  const commonLoginHour = await loginHistoryModel.commonLoginHour(user.id);
  const recentFailed = await loginHistoryModel.countFailedSince(
    user.id,
    new Date(Date.now() - 15 * 60 * 1000)
  );

  // ---- 3. AI + Rule-Based Risk Analysis ----
  const risk = evaluateRisk(
    {
      ipAddress: context.ipAddress,
      deviceType: context.deviceType,
      deviceName: context.deviceName,
      browser: context.browser,
      os: context.os,
      locationCity: context.locationCity,
      locationCountry: context.locationCountry,
      hour: new Date().getHours(),
      commonLoginHour: commonLoginHour ? commonLoginHour.hour : null,
      recentFailedAttempts: recentFailed,
      suspiciousIp: isSuspiciousIp(context.ipAddress),
    },
    { history, trusted }
  );

  // ---- 4. Persist login attempt + risk report ----
  const loginRecord = await loginHistoryModel.create({
    userId: user.id,
    ...context,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    status: 'verification_pending',
  });

  await riskReportModel.create({
    userId: user.id,
    loginHistoryId: loginRecord.id,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    riskFactors: risk.riskFactors,
    suggestedAction: risk.suggestedAction,
  });

  // ---- 4b. Device trust summary + security alerts ----
  const knownDevice = trusted.device;
  const deviceTrust = {
    known: !!knownDevice,
    isNewDevice: !knownDevice && !!context.deviceToken,
    trustScore: knownDevice ? knownDevice.trust_score ?? 0 : 0,
    deviceName: knownDevice ? knownDevice.device_name : context.deviceName,
    deviceType: context.deviceType,
    browser: context.browser,
    os: context.os,
  };

  const factorCodes = (risk.riskFactors || []).map((f) => f.code);
  if (deviceTrust.isNewDevice) {
    recordAlertSafe({
      userId: user.id,
      loginHistoryId: loginRecord.id,
      type: 'new_device',
      severity: 'medium',
      title: 'New device detected',
      message: `A previously unknown device signed in (${context.deviceName || context.deviceType} · ${context.browser} · ${context.os}).`,
      context,
      riskScore: risk.riskScore,
    });
  }
  if (factorCodes.includes('UNUSUAL_LOGIN_TIME') || factorCodes.includes('SUSPICIOUS_IP')) {
    recordAlertSafe({
      userId: user.id,
      loginHistoryId: loginRecord.id,
      type: 'unusual_activity',
      severity: 'medium',
      title: 'Unusual sign-in activity',
      message: `Sign-in pattern deviated from your normal behaviour (${context.deviceType} from ${context.locationCity || 'unknown location'}).`,
      context,
      riskScore: risk.riskScore,
    });
  }
  if (risk.riskLevel === 'high') {
    recordAlertSafe({
      userId: user.id,
      loginHistoryId: loginRecord.id,
      type: 'high_risk_login',
      severity: 'high',
      title: 'High-risk sign-in blocked pending MFA',
      message: `This sign-in scored ${risk.riskScore}/100 (high). OTP verification and owner approval are required.`,
      context,
      riskScore: risk.riskScore,
    });
  }

  // ---- 5. Adaptive authentication decision ----
  const challengeToken = signChallengeToken(user, loginRecord.id, risk.riskLevel);

  if (risk.riskLevel === 'low') {
    if (!user.security_pin_hash) {
      const otpCode = await issueOtp(user.id, 'login', 'email');
      await sendOtpChannels({ user, otpCode, purpose: 'login' });
    }
    await auditService.log(req, {
      userId: user.id,
      action: 'LOW_RISK_LOGIN',
      entity: 'login_history',
      entityId: loginRecord.id,
      details: { riskScore: risk.riskScore, factors: risk.riskFactors },
    });
    return success(res, {
      challengeToken,
      riskScore: risk.riskScore,
      riskLevel: risk.riskLevel,
      riskFactors: risk.riskFactors,
      deviceTrust,
      requires: user.security_pin_hash ? 'pin' : 'otp',
      message: 'Low risk detected. Verify your identity to continue.',
    });
  }

  if (risk.riskLevel === 'medium') {
    const otpCode = await issueOtp(user.id, 'login', 'email');
    await sendOtpChannels({ user, otpCode, purpose: 'login' });
    await sendAlert({
      user,
      type: 'alert',
      subject: 'Medium-risk login attempt detected',
      html: `<p>We detected an unusual sign-in on ${context.deviceType} (${context.browser}, ${context.os}) from ${context.locationCity}, ${context.locationCountry}. Verify the OTP we just sent to confirm it was you.</p>`,
      smsText: `AI Identity: medium-risk sign-in on ${context.browser} from ${context.locationCity}. An OTP was emailed to you.`,
      pushTitle: 'Medium-risk sign-in detected',
      pushBody: 'Confirm it was you with the emailed OTP.',
    });
    await auditService.log(req, {
      userId: user.id,
      action: 'MEDIUM_RISK_OTP_SENT',
      entity: 'login_history',
      entityId: loginRecord.id,
      details: { riskScore: risk.riskScore },
    });
    return success(res, {
      challengeToken,
      riskScore: risk.riskScore,
      riskLevel: risk.riskLevel,
      riskFactors: risk.riskFactors,
      deviceTrust,
      requires: 'otp',
      message: 'OTP sent to your email. Verify to continue.',
    });
  }

  // ---- HIGH risk: alert first, then MFA (OTP). Correct OTP -> owner approval. 3 failed OTPs -> 15-min lock ----
  const owner = await userModel.findOwner();
  const alertPromises = [];

  if (owner) {
    alertPromises.push(
      sendAlert({
        user: owner,
        type: 'approval',
        subject: 'High-risk login attempt',
        html: `<p><strong>${user.full_name}</strong> (${user.email}) is attempting a high-risk sign-in.</p>
               <p>Device: ${context.deviceType} / ${context.browser} / ${context.os}</p>
               <p>Location: ${context.locationCity}, ${context.locationCountry} (IP ${context.ipAddress})</p>
               <p>Risk score: ${risk.riskScore} (${risk.riskLevel})</p>
               <p>An OTP was sent for MFA. If verification fails, this login will be blocked and sent to you for approval.</p>`,
        smsText: `AI Identity: ${user.full_name} is attempting a high-risk sign-in. MFA required.`,
        pushTitle: 'High-risk sign-in attempt',
        pushBody: `${user.full_name} has a high-risk sign-in requiring MFA.`,
      })
    );
    recordAlertSafe({
      userId: owner.id,
      loginHistoryId: loginRecord.id,
      type: 'high_risk_login',
      severity: 'high',
      title: `High-risk sign-in: ${user.full_name}`,
      message: `${user.full_name} (${user.email}) scored ${risk.riskScore}/100 on a sign-in from ${context.locationCity || 'unknown location'}.`,
      context,
      riskScore: risk.riskScore,
    });
  }

  alertPromises.push(
    sendAlert({
      user,
      type: 'high_priority',
      subject: 'High-risk sign-in detected - verify with OTP',
      html: `<p>We detected a high-risk sign-in on your account.</p>
             <p>Device: ${context.deviceType} / ${context.browser} / ${context.os}</p>
             <p>Location: ${context.locationCity}, ${context.locationCountry} (IP ${context.ipAddress})</p>
             <p>Risk score: ${risk.riskScore}</p>
             <p>We emailed an OTP to verify it is you. A wrong attempt will block the login and notify the owner.</p>`,
      smsText: `AI Identity: high-risk sign-in on ${context.browser} from ${context.locationCity}. Check your email for the OTP.`,
      pushTitle: 'High-risk sign-in - OTP required',
      pushBody: `A sign-in from ${context.locationCity} scored ${risk.riskScore}. OTP sent.`,
    })
  );

  await Promise.all(alertPromises);

  const otpCode = await issueOtp(user.id, 'login', 'email');
  await sendOtpChannels({ user, otpCode, purpose: 'login' });

  await auditService.log(req, {
    userId: user.id,
    action: 'HIGH_RISK_MFA_REQUIRED',
    entity: 'login_history',
    entityId: loginRecord.id,
    details: { riskScore: risk.riskScore, factors: risk.riskFactors },
  });

  return success(res, {
    challengeToken,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    riskFactors: risk.riskFactors,
    deviceTrust,
    requires: 'otp',
    message: 'High-risk login detected. An OTP was sent to verify your identity. Failed attempts will block the login.',
  });
});

// ---------------------------------------------------------------
// POST /api/auth/verify-pin   (LOW risk path)
// ---------------------------------------------------------------
const verifyPin = asyncHandler(async (req, res, next) => {
  const { challengeToken, pin } = req.body;
  const payload = verifyChallengeToken(challengeToken);
  const user = await userModel.findById(payload.sub);
  if (!user) return next(new AppError('Account not found', 404, 'NOT_FOUND'));

  if (!user.security_pin_hash) {
    return next(new AppError('No security PIN configured. Use OTP verification instead.', 400, 'NO_PIN'));
  }
  const ok = await bcrypt.compare(String(pin), user.security_pin_hash);
  if (!ok) {
    await auditService.log(req, { userId: user.id, action: 'PIN_VERIFY_FAILED', entity: 'login_history', entityId: payload.loginHistoryId });
    return next(new AppError('Incorrect PIN', 401, 'PIN_INVALID'));
  }

  const context = await loginHistoryModel.findById(payload.loginHistoryId);
  const session = await finalizeLogin(user, payload.loginHistoryId, {
    deviceToken: context.device_token,
    ...context,
  });

  await auditService.log(req, { userId: user.id, action: 'LOGIN_ALLOWED_VIA_PIN', entity: 'login_history', entityId: payload.loginHistoryId });
  return success(res, session, 'Identity verified. Welcome back.');
});

// ---------------------------------------------------------------
// Helper: after a correct HIGH-risk OTP, request owner approval
// ---------------------------------------------------------------
async function requestOwnerApproval(req, user, loginHistoryId, loginRecord) {
  const owner = await userModel.findOwner();
  if (owner) {
    await sendAlert({
      user: owner,
      type: 'approval',
      subject: 'New login approval request',
      html: `<p><strong>${user.full_name}</strong> (${user.email}) passed OTP on a high-risk sign-in and is waiting for your approval.</p>
             <p>Device: ${loginRecord.device_type || 'Unknown'} / ${loginRecord.browser || 'Unknown'} / ${loginRecord.os || 'Unknown'}</p>
             <p>Location: ${loginRecord.location_city || 'Unknown'}, ${loginRecord.location_country || 'Unknown'} (IP ${loginRecord.ip_address})</p>
             <p>Risk score: ${loginRecord.risk_score}</p>
             <p>Review in the <a href="${process.env.FRONTEND_URL || ''}/approval">Owner Approval Dashboard</a>.</p>`,
      smsText: `AI Identity: ${user.full_name} passed MFA on a high-risk login. Awaiting your approval.`,
      pushTitle: 'Approval needed',
      pushBody: `${user.full_name} has a high-risk sign-in awaiting review.`,
    });
  }

  await loginHistoryModel.updateStatus(loginHistoryId, { status: 'pending_approval' });
  await approvalLogModel.create({
    loginHistoryId,
    userId: user.id,
    note: `High-risk login (score ${loginRecord.risk_score}) passed MFA, awaiting owner approval`,
  });

  await auditService.log(req, {
    userId: user.id,
    action: 'HIGH_RISK_OTP_VERIFIED_AWAITING_APPROVAL',
    entity: 'login_history',
    entityId: loginHistoryId,
    details: { riskScore: loginRecord.risk_score },
  });
}

// ---------------------------------------------------------------
// POST /api/auth/verify-otp   (MEDIUM / HIGH MFA path)
// ---------------------------------------------------------------
const verifyOtpLogin = asyncHandler(async (req, res, next) => {
  const { challengeToken, otp } = req.body;
  const payload = verifyChallengeToken(challengeToken);
  const user = await userModel.findById(payload.sub);
  if (!user) return next(new AppError('Account not found', 404, 'NOT_FOUND'));

  const loginRecord = await loginHistoryModel.findById(payload.loginHistoryId);
  if (!loginRecord) return next(new AppError('Login session expired', 410, 'GONE'));

  try {
    await verifyOtp(user.id, otp, 'login');
  } catch (err) {
    if (loginRecord.risk_level === 'high') {
      const att = await userModel.recordFailedOtpAttempt(user.id);
      const locked = att.locked_until && new Date(att.locked_until) > new Date();
      await auditService.log(req, {
        userId: user.id,
        action: 'HIGH_RISK_OTP_FAILED',
        entity: 'login_history',
        entityId: payload.loginHistoryId,
        details: { attempts: att.failed_attempts },
      });
      if (locked) {
        return next(new AppError('Too many wrong OTP attempts. Account locked for 15 minutes.', 423, 'ACCOUNT_TEMP_LOCKED'));
      }
      const left = Math.max(0, 3 - att.failed_attempts);
      return next(new AppError(`Invalid OTP. ${left} attempt(s) left before the account is locked for 15 minutes.`, 401, 'OTP_INVALID'));
    }
    return next(err);
  }

  // HIGH risk: correct OTP is verified. Owners pass straight through (there is no other
  // owner to approve a locked-out admin); normal users need owner approval.
  if (loginRecord.risk_level === 'high') {
    await userModel.resetFailedAttempts(user.id);
    if (user.is_owner) {
      const session = await finalizeLogin(user, payload.loginHistoryId, {
        ...loginRecord,
        deviceToken: loginRecord.device_token,
      });
      await auditService.log(req, {
        userId: user.id,
        action: 'OWNER_LOGIN_ALLOWED_AFTER_MFA',
        entity: 'login_history',
        entityId: payload.loginHistoryId,
      });
      return success(res, session, 'Owner verified. Welcome back.');
    }
    await requestOwnerApproval(req, user, payload.loginHistoryId, loginRecord);
    return success(res, {
      requires: 'approval',
      challengeToken,
      status: 'pending_approval',
    }, 'OTP verified. Waiting for owner approval.');
  }

  const session = await finalizeLogin(user, payload.loginHistoryId, {
    ...loginRecord,
    deviceToken: loginRecord.device_token,
  });

  await auditService.log(req, { userId: user.id, action: 'LOGIN_ALLOWED_VIA_OTP', entity: 'login_history', entityId: payload.loginHistoryId });
  return success(res, session, 'OTP verified. Welcome back.');
});

// ---------------------------------------------------------------
// POST /api/auth/verify-totp   (authenticator app)
// ---------------------------------------------------------------
const verifyTotpLogin = asyncHandler(async (req, res, next) => {
  const { challengeToken, code } = req.body;
  const payload = verifyChallengeToken(challengeToken);
  const user = await userModel.findById(payload.sub);
  if (!user) return next(new AppError('Account not found', 404, 'NOT_FOUND'));

  if (!user.totp_enabled || !user.totp_secret) {
    return next(new AppError('TOTP is not enabled on this account', 400, 'TOTP_NOT_ENABLED'));
  }
  const ok = totpService.verifyCode(user.totp_secret, code);
  if (!ok) return next(new AppError('Invalid authenticator code', 401, 'TOTP_INVALID'));

  const loginRecord = await loginHistoryModel.findById(payload.loginHistoryId);
  if (!loginRecord) return next(new AppError('Login session expired', 410, 'GONE'));

  const session = await finalizeLogin(user, payload.loginHistoryId, {
    ...loginRecord,
    deviceToken: loginRecord.device_token,
  });
  await auditService.log(req, { userId: user.id, action: 'LOGIN_ALLOWED_VIA_TOTP', entity: 'login_history', entityId: payload.loginHistoryId });
  return success(res, session, 'Authenticator verified. Welcome back.');
});

// ---------------------------------------------------------------
// POST /api/auth/verify-biometric  (fingerprint / face ID)
// ---------------------------------------------------------------
const verifyBiometric = asyncHandler(async (req, res, next) => {
  const { challengeToken, deviceToken } = req.body;
  const payload = verifyChallengeToken(challengeToken);
  const user = await userModel.findById(payload.sub);
  if (!user) return next(new AppError('Account not found', 404, 'NOT_FOUND'));

  const device = await trustedDeviceModel.findByToken(user.id, normalizeDeviceToken(deviceToken));
  if (!device || !device.biometric_enrolled) {
    return next(new AppError('No biometric enrolled on this device', 400, 'BIOMETRIC_NOT_ENROLLED'));
  }

  const loginRecord = await loginHistoryModel.findById(payload.loginHistoryId);
  const session = await finalizeLogin(user, payload.loginHistoryId, {
    ...loginRecord,
    deviceToken: loginRecord.device_token,
  });
  await auditService.log(req, { userId: user.id, action: 'LOGIN_ALLOWED_VIA_BIOMETRIC', entity: 'login_history', entityId: payload.loginHistoryId });
  return success(res, session, 'Biometric verified. Welcome back.');
});

// ---------------------------------------------------------------
// POST /api/auth/check-status  (poll for HIGH-risk approval)
// ---------------------------------------------------------------
const checkStatus = asyncHandler(async (req, res, next) => {
  const { challengeToken } = req.body;
  const payload = verifyChallengeToken(challengeToken);
  const user = await userModel.findById(payload.sub);
  if (!user) return next(new AppError('Account not found', 404, 'NOT_FOUND'));

  const approval = await approvalLogModel.findByLoginHistory(payload.loginHistoryId);
  const loginRecord = await loginHistoryModel.findById(payload.loginHistoryId);

  if (!approval || approval.status === 'pending') {
    return success(res, { status: 'pending', message: 'Awaiting owner approval.' });
  }

  if (approval.status === 'approved') {
    const session = await finalizeLogin(user, payload.loginHistoryId, {
      ...loginRecord,
      deviceToken: loginRecord.device_token,
    });
    return success(res, { status: 'approved', ...session }, 'Owner approved your login.');
  }

  await loginHistoryModel.updateStatus(payload.loginHistoryId, { status: 'blocked', failure_reason: 'Rejected by owner' });
  await auditService.log(req, { userId: user.id, action: 'LOGIN_REJECTED_BY_OWNER', entity: 'login_history', entityId: payload.loginHistoryId });
  return success(res, { status: 'rejected' }, 'Owner rejected this login.', 200);
});

// ---------------------------------------------------------------
// POST /api/auth/refresh
// ---------------------------------------------------------------
const refresh = asyncHandler(async (req, res, next) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return next(new AppError('Refresh token required', 400, 'VALIDATION'));

  if (await revokedTokenModel.isRevoked(refreshToken)) {
    return next(new AppError('Session revoked. Please sign in again.', 401, 'UNAUTHORIZED'));
  }

  const payload = verifyRefreshToken(refreshToken);
  const user = await userModel.findById(payload.sub);
  if (!user) return next(new AppError('Account not found', 404, 'NOT_FOUND'));

  return success(res, buildSession(user), 'Tokens refreshed.');
});

// ---------------------------------------------------------------
// POST /api/auth/logout
// ---------------------------------------------------------------
const logout = asyncHandler(async (req, res, next) => {
  await revokedTokenModel.revoke(req.token, req.user ? req.user.id : null);
  if (req.body && req.body.refreshToken) {
    await revokedTokenModel.revoke(req.body.refreshToken, req.user ? req.user.id : null);
  }
  await auditService.log(req, {
    userId: req.user ? req.user.id : null,
    action: 'LOGOUT',
    entity: 'user',
    entityId: req.user ? req.user.id : null,
  });
  return success(res, null, 'Logged out successfully.');
});

// ---------------------------------------------------------------
// GET /api/auth/me
// ---------------------------------------------------------------
const me = asyncHandler(async (req, res, next) => {
  const user = await userModel.findById(req.user.id);
  return success(res, publicUser(user));
});

module.exports = {
  register,
  verifyRegistration,
  login,
  verifyPin,
  verifyOtpLogin,
  verifyTotpLogin,
  verifyBiometric,
  checkStatus,
  refresh,
  logout,
  me,
  publicUser,
};
