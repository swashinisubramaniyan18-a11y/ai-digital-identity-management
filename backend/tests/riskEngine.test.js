const assert = require('assert');
const { evaluateRisk, RISK_LEVELS } = require('../services/riskEngineService');

function run(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}:`, err.message);
    process.exitCode = 1;
  }
}

const baseContext = {
  ipAddress: '203.0.113.10',
  deviceType: 'Desktop',
  deviceName: 'Windows PC',
  browser: 'Chrome',
  os: 'Windows 11',
  locationCity: 'New Delhi',
  locationCountry: 'IN',
  hour: 10,
  commonLoginHour: 10,
  recentFailedAttempts: 0,
  suspiciousIp: false,
};

// 1. Completely new everything -> 25+15+20 = 60 = medium (per spec 31-70)
run('new device/browser/location is medium risk (60)', () => {
  const r = evaluateRisk(baseContext, { history: [], trusted: {} });
  assert.strictEqual(r.riskLevel, 'medium', JSON.stringify(r));
  assert.strictEqual(r.riskScore, 60);
});

// 1b. New everything + suspicious IP + failed attempts -> high (clamped 100)
run('new + suspicious IP + failed attempts is high risk', () => {
  const r = evaluateRisk(
    { ...baseContext, suspiciousIp: true, recentFailedAttempts: 3 },
    { history: [], trusted: {} }
  );
  assert.strictEqual(r.riskLevel, 'high', JSON.stringify(r));
  assert.strictEqual(r.riskScore, 100);
});

// 2. Fully trusted context -> low risk
run('fully trusted context is low risk', () => {
  const history = [
    { location_city: 'New Delhi', location_country: 'IN' },
  ];
  const trusted = {
    device: { device_name: 'Windows PC' },
    browserOs: { browser: 'Chrome', os: 'Windows 11' },
  };
  const r = evaluateRisk(baseContext, { history, trusted });
  assert.strictEqual(r.riskLevel, 'low', JSON.stringify(r));
  assert.ok(r.riskScore <= 30, `score ${r.riskScore}`);
});

// 3. Suspicious IP adds +30
run('suspicious IP raises score by 30', () => {
  const r = evaluateRisk({ ...baseContext, suspiciousIp: true }, { history: [], trusted: {} });
  const r2 = evaluateRisk(baseContext, { history: [], trusted: {} });
  assert.strictEqual(r.riskScore - r2.riskScore, 30);
});

// 4. Multiple failed attempts adds +25
run('failed attempts raise score by 25', () => {
  const r = evaluateRisk({ ...baseContext, recentFailedAttempts: 3 }, { history: [], trusted: {} });
  const r2 = evaluateRisk(baseContext, { history: [], trusted: {} });
  assert.strictEqual(r.riskScore - r2.riskScore, 25);
});

// 5. Unusual login time adds +20
run('unusual login time raises score by 20', () => {
  const r = evaluateRisk({ ...baseContext, hour: 3, commonLoginHour: 10 }, { history: [], trusted: {} });
  const r2 = evaluateRisk({ ...baseContext, commonLoginHour: 10 }, { history: [], trusted: {} });
  assert.strictEqual(r.riskScore - r2.riskScore, 20);
});

// 6. Risk thresholds match spec
run('risk level boundaries match spec', () => {
  assert.strictEqual(evaluateRisk(baseContext, { history: [{ location_city: 'New Delhi', location_country: 'IN' }], trusted: { device: { device_name: 'x' }, browserOs: {} } }).riskLevel, 'low');
  const med = evaluateRisk({ ...baseContext, suspiciousIp: true, hour: 3, commonLoginHour: 10, recentFailedAttempts: 3 }, { history: [], trusted: {} });
  assert.strictEqual(med.riskLevel, 'high');
});

// 7. Factor weights match the table exactly
run('factor weights match spec table', () => {
  const { RISK_FACTOR_WEIGHTS } = require('../services/riskEngineService');
  const expected = {
    NEW_DEVICE: 25, NEW_BROWSER: 15, UNKNOWN_LOCATION: 20, SUSPICIOUS_IP: 30,
    UNUSUAL_LOGIN_TIME: 20, MULTIPLE_FAILED_ATTEMPTS: 25,
    TRUSTED_DEVICE: -20, TRUSTED_BROWSER: -10, TRUSTED_LOCATION: -10, NORMAL_BEHAVIOUR: -15,
  };
  assert.deepStrictEqual(
    Object.fromEntries(Object.entries(RISK_FACTOR_WEIGHTS).map(([k, v]) => [k, v.points])),
    expected
  );
});

console.log('--- Risk engine tests complete ---');
