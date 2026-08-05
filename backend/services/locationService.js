const geoip = require('geoip-lite');
const env = require('../config/env');

const KNOWN_DATACENTER_ORGS = ['amazon', 'azure', 'google cloud', 'digitalocean', 'linode',
  'vultr', 'hetzner', 'ovh', 'microsoft', 'oracle cloud', 'aws', 'alibaba', 'cloudflare', 'akamai'];

function isPrivateIp(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4) return false;
  return (
    parts[0] === 10 ||
    parts[0] === 127 ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    (parts[0] === 169 && parts[1] === 254) ||
    (parts[0] === 0)
  );
}

function isSuspiciousIp(ip) {
  if (env.security.suspiciousIps.includes(ip)) return true;
  if (isPrivateIp(ip)) return false;
  const geo = geoip.lookup(ip);
  if (!geo) return false;
  const org = (geo.org || '').toLowerCase();
  const isDatacenter = KNOWN_DATACENTER_ORGS.some((o) => org.includes(o));
  if (isDatacenter) return true;
  if (geo.country && ['ZZ'].includes(geo.country)) return true;
  return false;
}

function getLocation(ip) {
  if (isPrivateIp(ip)) {
    return { city: 'Unknown', country: 'Local Network', lat: 0, lng: 0, source: 'local' };
  }
  const geo = geoip.lookup(ip);
  if (!geo) {
    return { city: 'Unknown', country: 'Unknown', lat: null, lng: null, source: 'none' };
  }
  return {
    city: geo.city || 'Unknown',
    country: geo.country || 'Unknown',
    lat: geo.ll ? geo.ll[0] : null,
    lng: geo.ll ? geo.ll[1] : null,
    source: 'ip-geo',
  };
}

module.exports = { getLocation, isSuspiciousIp, isPrivateIp };
