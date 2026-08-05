import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';
import OTPModal from '../components/OTPModal';

export default function RegisterPage() {
  const { register, verifyRegistration } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [loading, setLoading] = useState(false);

  const [pendingEmail, setPendingEmail] = useState('');
  const [showOtp, setShowOtp] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);

      const payload = { fullName, email, phone, password };

      const result = await register(payload);

      setPendingEmail(email);
      setInfo(result?.message || 'Registration successful. Check your email OTP.');
      setShowOtp(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtp = async (otp) => {
    try {
      setLoading(true);
      setError('');

      const result = await verifyRegistration({ email: pendingEmail, otp });

      setShowOtp(false);
      navigate('/login');
    } catch (err) {
      setError(err.response?.data?.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <span className="auth-logo">◈</span>
          <h1>Create Account</h1>
          <p>Join the AI Digital Identity platform</p>
        </div>

        {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert type="info">{info}</Alert>}

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="field">
            <span>Full Name</span>
            <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </label>

          <label className="field">
            <span>Email</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>

          <label className="field">
            <span>Phone (optional)</span>
            <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              className="input"
              type="password"
              value={password}
              minLength={8}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span>Confirm Password</span>
            <input
              className="input"
              type="password"
              value={confirm}
              minLength={8}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </label>

          <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? 'Creating account...' : 'Register'}
          </button>
        </form>

        <p className="auth-alt">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>

      <OTPModal
        open={showOtp}
        title="Verify your email"
        subtitle="Enter the 6-digit code we emailed you."
        onCancel={() => setShowOtp(false)}
        onSubmit={handleOtp}
        loading={loading}
      />
    </div>
  );
}
