const UAParser = require('ua-parser-js');

function normalizeDeviceType(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('mobile') || t.includes('phone') || t.includes('android')) return 'Mobile';
  if (t.includes('tablet') || t.includes('ipad')) return 'Tablet';
  if (t.includes('laptop') || t.includes('notebook') || t.includes('macbook')) return 'Laptop';
  if (t.includes('smarttv') || t.includes('tv')) return 'Smart TV';
  return 'Desktop';
}

function detectFromUserAgent(userAgent, platformHint) {
  const parser = new UAParser(userAgent || '');
  const result = parser.getResult();

  let os = result.os && result.os.name ? result.os.name : 'Unknown OS';
  if (os === 'Windows') os = `Windows ${result.os.version || ''}`.trim();

  const browser = result.browser && result.browser.name ? result.browser.name : 'Unknown Browser';
  const deviceType = normalizeDeviceType(platformHint || result.device.type);

  let deviceName = deviceType;
  if (result.device && result.device.model) {
    deviceName = result.device.model;
  } else if (os.includes('Windows')) {
    deviceName = 'Windows PC';
  } else if (os.includes('Mac OS')) {
    deviceName = 'Apple Computer';
  } else if (os.includes('Android')) {
    deviceName = 'Android Phone';
  } else if (os.includes('iOS')) {
    deviceName = 'iPhone';
  }

  return { deviceType, deviceName, browser, os };
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const first = String(forwarded).split(',')[0].trim();
    if (first) return first;
  }
  return req.ip || req.connection.remoteAddress || '0.0.0.0';
}

function collectContext(req, body = {}) {
  const uaInfo = detectFromUserAgent(req.headers['user-agent'], body.platformHint);
  return {
    ipAddress: getClientIp(req),
    ...uaInfo,
    deviceToken: body.deviceToken || null,
  };
}

module.exports = { collectContext, detectFromUserAgent, getClientIp, normalizeDeviceType };
