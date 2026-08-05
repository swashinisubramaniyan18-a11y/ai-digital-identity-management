/**
 * Rule-Based AI Risk Analysis Engine
 *
 * Evaluates a login attempt against the user's historical behaviour and
 * current context, producing a final risk score (0–100) plus the exact
 * factors that contributed.
 *
 *   LOW    (0–30)   -> allow after PIN / biometric verification
 *   MEDIUM (31–70)  -> allow after OTP verification
 *   HIGH   (71–100) -> block; requires owner approval
 */

const RISK_FACTOR_WEIGHTS = {
  NEW_DEVICE: { points: 25, label: 'New Device' },
  NEW_BROWSER: { points: 15, label: 'New Browser' },
  UNKNOWN_LOCATION: { points: 20, label: 'Unknown Location' },
  SUSPICIOUS_IP: { points: 30, label: 'Suspicious IP' },
  UNUSUAL_LOGIN_TIME: { points: 20, label: 'Unusual Login Time' },
  MULTIPLE_FAILED_ATTEMPTS: { points: 25, label: 'Multiple Failed Attempts' },
  TRUSTED_DEVICE: { points: -20, label: 'Trusted Device' },
  TRUSTED_BROWSER: { points: -10, label: 'Trusted Browser' },
  TRUSTED_LOCATION: { points: -10, label: 'Trusted Location' },
  NORMAL_BEHAVIOUR: { points: -15, label: 'Normal User Behaviour' },
};

const RISK_LEVELS = {
  LOW: { min: 0, max: 30 },
  MEDIUM: { min: 31, max: 70 },
  HIGH: { min: 71, max: 100 },
};

function clamp(score) {
  return Math.max(0, Math.min(100, score));
}

function getRiskLevel(score) {
  if (score >= RISK_LEVELS.HIGH.min) return 'high';
  if (score >= RISK_LEVELS.MEDIUM.min) return 'medium';
  return 'low';
}

function getSuggestedAction(level) {
  switch (level) {
    case 'low': return 'allow';
    case 'medium': return 'verify';
    default: return 'block';
  }
}

function addFactor(factors, code, note) {
  const weight = RISK_FACTOR_WEIGHTS[code];
  if (!weight) return factors;
  factors.push({
    code,
    label: weight.label,
    points: weight.points,
    note: note || weight.label,
  });
  return factors;
}

function isUnusualLoginTime(currentHour, commonHour) {
  if (commonHour === null || commonHour === undefined) return false;
  let diff = Math.abs(currentHour - commonHour);
  if (diff > 12) diff = 24 - diff;
  return diff >= 5;
}

function isTrustedLocation(context, history) {
  if (context.locationCity === 'Unknown') return false;
  return history.some(
    (h) =>
      h.location_city &&
      h.location_city.toLowerCase() === context.locationCity.toLowerCase() &&
      h.location_country &&
      h.location_country.toLowerCase() === (context.locationCountry || '').toLowerCase()
  );
}

function evaluateBehaviour(context, history, trusted) {
  const factors = [];
  let score = 0;

  // --- Positive signals (already trusted) ---
  if (trusted.device) {
    score += RISK_FACTOR_WEIGHTS.TRUSTED_DEVICE.points;
    addFactor(factors, 'TRUSTED_DEVICE', `Device "${trusted.device.device_name}" already trusted`);
  }

  if (trusted.browserOs) {
    score += RISK_FACTOR_WEIGHTS.TRUSTED_BROWSER.points;
    addFactor(factors, 'TRUSTED_BROWSER', `${context.browser} on ${context.os} is a known combination`);
  }

  if (isTrustedLocation(context, history)) {
    score += RISK_FACTOR_WEIGHTS.TRUSTED_LOCATION.points;
    addFactor(factors, 'TRUSTED_LOCATION', `${context.locationCity}, ${context.locationCountry} is a frequent location`);
  }

  // --- Negative signals (novel context) ---
  if (!trusted.device) {
    score += RISK_FACTOR_WEIGHTS.NEW_DEVICE.points;
    addFactor(factors, 'NEW_DEVICE', `${context.deviceType} not seen before (token absent or unverified)`);
  }

  if (!trusted.browserOs) {
    score += RISK_FACTOR_WEIGHTS.NEW_BROWSER.points;
    addFactor(factors, 'NEW_BROWSER', `${context.browser} / ${context.os} combination not previously trusted`);
  }

  if (context.locationCity === 'Unknown') {
    score += RISK_FACTOR_WEIGHTS.UNKNOWN_LOCATION.points;
    addFactor(factors, 'UNKNOWN_LOCATION', 'Could not resolve a known location for this IP');
  } else if (!isTrustedLocation(context, history)) {
    score += RISK_FACTOR_WEIGHTS.UNKNOWN_LOCATION.points;
    addFactor(factors, 'UNKNOWN_LOCATION', `${context.locationCity}, ${context.locationCountry} is not a previous location`);
  }

  if (context.suspiciousIp) {
    score += RISK_FACTOR_WEIGHTS.SUSPICIOUS_IP.points;
    addFactor(factors, 'SUSPICIOUS_IP', `IP ${context.ipAddress} matched suspicious / datacenter ranges`);
  }

  if (isUnusualLoginTime(context.hour, context.commonLoginHour)) {
    score += RISK_FACTOR_WEIGHTS.UNUSUAL_LOGIN_TIME.points;
    addFactor(factors, 'UNUSUAL_LOGIN_TIME', `Login at ${context.hour}:00 is unusual (usual ~${context.commonLoginHour}:00)`);
  }

  if (context.recentFailedAttempts >= 3) {
    score += RISK_FACTOR_WEIGHTS.MULTIPLE_FAILED_ATTEMPTS.points;
    addFactor(factors, 'MULTIPLE_FAILED_ATTEMPTS', `${context.recentFailedAttempts} failed attempts in the last 15 minutes`);
  }

  // --- Behavioural normalcy ---
  const matchesTime = !isUnusualLoginTime(context.hour, context.commonLoginHour);
  const matchesLocation = isTrustedLocation(context, history);
  const matchesDevice = !!trusted.device;

  if (matchesTime && matchesLocation && matchesDevice && !context.suspiciousIp) {
    score += RISK_FACTOR_WEIGHTS.NORMAL_BEHAVIOUR.points;
    addFactor(factors, 'NORMAL_BEHAVIOUR', 'Device, location, time and IP all match normal behaviour');
  }

  return { score: clamp(score), factors };
}

/**
 * @param {Object} context
 *   { ipAddress, deviceType, deviceName, browser, os, locationCity, locationCountry,
 *     hour, commonLoginHour, recentFailedAttempts, suspiciousIp }
 * @param {Object} data
 *   { history: [], trusted: { device, browserOs }, }
 */
function evaluateRisk(context, data) {
  const behaviour = evaluateBehaviour(context, data.history || [], data.trusted || {});
  const level = getRiskLevel(behaviour.score);
  return {
    riskScore: behaviour.score,
    riskLevel: level,
    riskFactors: behaviour.factors,
    suggestedAction: getSuggestedAction(level),
  };
}

module.exports = { evaluateRisk, RISK_FACTOR_WEIGHTS, RISK_LEVELS, getRiskLevel };
