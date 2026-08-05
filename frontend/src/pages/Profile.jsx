import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';
import Spinner from '../components/Spinner';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    api.get('/profile').then(({ data }) => {
      setFullName(data.data.fullName);
      setPhone(data.data.phone || '');
    }).catch(() => {});
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setInfo('');
    try {
      const { data } = await api.put('/profile', { fullName, phone });
      setUser(data.data);
      setInfo('Profile updated.');
    } catch (err) {
      setError(err.response?.data?.message || 'Update failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-heading">
        <h2>Profile</h2>
        <p className="muted">Manage your personal details.</p>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
      {info && <Alert type="success" onClose={() => setInfo('')}>{info}</Alert>}

      <div className="profile-grid">
        <section className="card">
          <form onSubmit={save} className="auth-form">
            <label className="field">
              <span>Full Name</span>
              <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </label>
            <label className="field">
              <span>Email (cannot change)</span>
              <input className="input" value={user?.email || ''} disabled />
            </label>
            <label className="field">
              <span>Phone</span>
              <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <button className="btn btn-primary" disabled={loading}>
              {loading ? 'Saving…' : 'Save Changes'}
            </button>
          </form>
        </section>

        <section className="card">
          <h3>Account Summary</h3>
          <ul className="detail-list">
            <li><span>Role</span><strong>{user?.role}</strong></li>
            <li><span>Owner</span><strong>{user?.isOwner ? 'Yes' : 'No'}</strong></li>
            <li><span>Status</span><strong>{user?.accountStatus}</strong></li>
            <li><span>Email verified</span><strong>{user?.isEmailVerified ? 'Yes' : 'No'}</strong></li>
            <li><span>Phone verified</span><strong>{user?.isPhoneVerified ? 'Yes' : 'No'}</strong></li>
            <li><span>TOTP 2FA</span><strong>{user?.totpEnabled ? 'Enabled' : 'Disabled'}</strong></li>
            <li><span>Member since</span><strong>{new Date(user?.createdAt).toLocaleDateString()}</strong></li>
          </ul>
        </section>
      </div>
    </div>
  );
}
