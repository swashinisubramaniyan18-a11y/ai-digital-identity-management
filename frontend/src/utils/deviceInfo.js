function getDeviceToken() {
  let token = localStorage.getItem('deviceToken');
  if (!token) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('deviceToken', token);
  }
  return token;
}

function getPlatformHint() {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'Mobile';
  if (/iPad|Tablet/i.test(ua)) return 'Tablet';
  if (/iPhone|Windows Phone/i.test(ua)) return 'Mobile';
  return 'Laptop';
}

function getLoginContext() {
  return {
    deviceToken: getDeviceToken(),
    platformHint: getPlatformHint(),
  };
}

export { getDeviceToken, getPlatformHint, getLoginContext };
