import { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import { getDeviceToken } from '../utils/deviceInfo';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';
import TrustMeter from '../components/TrustMeter';

export default function TrustedDevices() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/devices');
      setDevices(data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load devices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const currentToken = getDeviceToken();

  const trustCurrent = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/devices/trust', { deviceToken: currentToken });
      setDevices((prev) => {
        const exists = prev.some((d) => d.device_token === currentToken);
        if (exists) return prev.map((d) => (d.device_token === currentToken ? data.data : d));
        return [data.data, ...prev];
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to trust this device.');
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id) => {
    if (!window.confirm('Revoke this trusted device?')) return;
    setBusy(true);
    try {
      await api.delete(`/devices/${id}`);
      setDevices((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to revoke device.');
    } finally {
      setBusy(false);
    }
  };

  const enroll = async (id) => {
    setBusy(true);
    try {
      const { data } = await api.post(`/devices/${id}/biometric`);
      setDevices((prev) => prev.map((d) => (d.id === id ? data.data : d)));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to enroll biometric.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-heading">
        <h2>Trusted Devices</h2>
        <p className="muted">Recognized devices reduce your risk score on future sign-ins.</p>
        <button className="btn btn-primary" onClick={trustCurrent} disabled={busy}>
          Trust this device
        </button>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      {loading ? (
        <Spinner />
      ) : (
        <section className="card">
          {devices.length === 0 && <p className="muted pad">No trusted devices yet. Trust your current device to lower risk on future logins.</p>}
          <div className="device-grid">
            {devices.map((d) => {
              const isCurrent = d.device_token === currentToken;
              return (
                <div key={d.id} className="device-card">
                  <div className="device-head">
                    <span className="device-icon">{d.device_type === 'Mobile' ? '☏' : '▣'}</span>
                    <div>
                      <strong>{d.device_name}</strong>
                      <p className="muted">{d.device_type} · {d.browser} · {d.os}</p>
                    </div>
                  </div>
                  <p className="muted">{d.location_city}, {d.location_country}</p>
                  <TrustMeter score={d.trust_score} />
                  <p className="muted">
                    Last used: {new Date(d.last_used).toLocaleString()} · Used {d.login_count || 1}×
                    {d.biometric_enrolled ? ' · Biometric ✓' : ''}
                  </p>
                  <div className="device-actions">
                    {isCurrent && <span className="chip chip-blue">Current</span>}
                    {d.biometric_enrolled && <span className="chip chip-green">Biometric ✓</span>}
                    {!d.biometric_enrolled && (
                      <button className="btn btn-ghost btn-sm" onClick={() => enroll(d.id)} disabled={busy}>
                        Enroll fingerprint
                      </button>
                    )}
                    <button className="btn btn-danger btn-sm" onClick={() => revoke(d.id)} disabled={busy}>
                      Revoke
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
