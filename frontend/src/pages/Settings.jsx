import { useState, useEffect } from 'react';
import api from '../api/axios';
import Alert from '../components/Alert';
import OTPModal from '../components/OTPModal';
import { useTheme, ACCENTS } from '../context/ThemeContext';

export default function Settings() {
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pin, setPin] = useState('');
  const [totp, setTotp] = useState(null);
  const [showTotpVerify, setShowTotpVerify] = useState(false);
  const [prefs, setPrefs] = useState({ email: true, sms: true, push: true });

  const [busy, setBusy] = useState(false);
  const { dark, toggleDark, accent, setAccent } = useTheme();

  useEffect(() => {
    api.get('/profile').then(({ data }) => {
      setPrefs(data.data.notificationPrefs || { email: true, sms: true, push: true });
    }).catch(() => {});
  }, []);

  const flash = (type, msg) => {
    if (type === 'error') { setError(msg); setInfo(''); }
    else { setInfo(msg); setError(''); }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put('/profile/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      flash('success', 'Password updated.');
    } catch (err) {
      flash('error', err.response?.data?.message || 'Password change failed.');
    } finally {
      setBusy(false);
    }
  };

  const savePin = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put('/profile/pin', { pin });
      setPin('');
      flash('success', 'Security PIN configured. Used for low-risk verification.');
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not save PIN.');
    } finally {
      setBusy(false);
    }
  };

  const startTotp = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/profile/totp/setup');
      setTotp(data.data);
      setShowTotpVerify(true);
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not start TOTP setup.');
    } finally {
      setBusy(false);
    }
  };

  const confirmTotp = async (code) => {
    setBusy(true);
    try {
      await api.post('/profile/totp/verify', { code });
      setShowTotpVerify(false);
      setTotp(null);
      flash('success', 'TOTP enabled. Use your authenticator app for high-risk sign-ins.');
    } catch (err) {
      flash('error', err.response?.data?.message || 'Invalid code.');
    } finally {
      setBusy(false);
    }
  };

  const disableTotp = async () => {
    if (!window.confirm('Disable authenticator two-factor authentication?')) return;
    setBusy(true);
    try {
      await api.delete('/profile/totp');
      flash('success', 'TOTP disabled.');
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not disable TOTP.');
    } finally {
      setBusy(false);
    }
  };

  const savePrefs = async () => {
    setBusy(true);
    try {
      const { data } = await api.put('/profile/notification-prefs', prefs);
      setPrefs(data.data);
      flash('success', 'Notification preferences saved.');
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not save preferences.');
    } finally {
      setBusy(false);
    }
  };

  const testChannels = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/notifications/test');
      const summary = Object.entries(data.data || {}).map(([k, v]) => `${k}: ${v?.success ? 'sent' : 'not configured'}`).join(', ');
      flash('success', summary ? `Test results — ${summary}` : 'Test attempted. No channels configured.');
    } catch (err) {
      flash('error', err.response?.data?.message || 'Could not send test notification.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-heading">
        <h2>Settings</h2>
        <p className="muted">Security, authentication and notification preferences.</p>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
      {info && <Alert type="success" onClose={() => setInfo('')}>{info}</Alert>}

      <div className="settings-grid">
        <section className="card">
          <h3>Change Password</h3>
          <form onSubmit={changePassword} className="auth-form">
            <label className="field">
              <span>Current Password</span>
              <input className="input" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            </label>
            <label className="field">
              <span>New Password</span>
              <input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} />
            </label>
            <button className="btn btn-primary" disabled={busy}>Update Password</button>
          </form>
        </section>

        <section className="card">
          <h3>Security PIN</h3>
          <p className="muted">Used to verify low-risk sign-ins on trusted devices.</p>
          <form onSubmit={savePin} className="auth-form">
            <label className="field">
              <span>PIN (4–8 digits)</span>
              <input className="input" inputMode="numeric" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} required />
            </label>
            <button className="btn btn-primary" disabled={busy}>Save PIN</button>
          </form>
        </section>

        <section className="card">
          <h3>Authenticator (TOTP)</h3>
          <p className="muted">Use Google Authenticator / Authy for high-risk sign-ins.</p>

          {totp && (
            <div className="totp-setup">
              <img src={totp.qr} alt="TOTP QR code" className="qr-img" />
              <p className="muted">Secret: <code>{totp.secret}</code></p>
              <p className="muted">Scan the QR, then enter a 6-digit code from your app.</p>
            </div>
          )}

          <div className="row gap">
            <button className="btn btn-primary" onClick={startTotp} disabled={busy}>
              {totp ? 'Re-generate secret' : 'Enable Authenticator'}
            </button>
            <button className="btn btn-danger" onClick={disableTotp} disabled={busy}>
              Disable
            </button>
          </div>
        </section>

        <section className="card">
          <h3>Notification Channels</h3>
          <p className="muted">Choose how you receive security alerts.</p>
          <div className="toggle-list">
            {[
              { key: 'email', label: 'Email alerts (Nodemailer)' },
              { key: 'sms', label: 'SMS alerts (Twilio)' },
              { key: 'push', label: 'Push notifications (Firebase)' },
            ].map((opt) => (
              <label key={opt.key} className="toggle-row">
                <input
                  type="checkbox"
                  checked={prefs[opt.key] !== false}
                  onChange={() => setPrefs({ ...prefs, [opt.key]: !(prefs[opt.key] !== false) })}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
          <button className="btn btn-primary" onClick={savePrefs} disabled={busy}>Save Preferences</button>
        </section>

        <section className="card">
          <h3>Test Notification Channels</h3>
          <p className="muted">Send a test alert through your configured email, SMS and push channels.</p>
          <div className="row gap">
            <button className="btn btn-ghost" onClick={testChannels} disabled={busy}>Send test notification</button>
          </div>
        </section>

        <section className="card">
          <h3>Theme</h3>
          <p className="muted">Choose your preferred appearance and accent color.</p>
          <div className="theme-section">
            <label className="toggle-row">
              <input type="checkbox" checked={dark} onChange={toggleDark} />
              <span>Dark mode</span>
            </label>
            <div className="accent-picker">
              <span className="muted">Accent color:</span>
              <div className="accent-options">
                {ACCENTS.map((a) => (
                  <button
                    key={a.name}
                    className={`accent-btn ${accent === a.name.toLowerCase() ? 'accent-active' : ''}`}
                    style={{ '--swatch': a.value }}
                    onClick={() => setAccent(a.name.toLowerCase())}
                    title={a.name}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      <OTPModal
        open={showTotpVerify}
        title="Confirm authenticator"
        subtitle="Enter a code from your authenticator app."
        onCancel={() => setShowTotpVerify(false)}
        onSubmit={confirmTotp}
        loading={busy}
      />
    </div>
  );
}
