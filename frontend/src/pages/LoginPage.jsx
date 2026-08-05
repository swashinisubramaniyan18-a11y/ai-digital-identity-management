import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';
import OTPModal from '../components/OTPModal';
import Spinner from '../components/Spinner';

export default function LoginPage() {
  const { login, verifyPin, verifyOtp, verifyTotp, verifyBiometric, checkStatus } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const [showOtp, setShowOtp] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const performLogin = async (email, password) => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const result = await login(email, password);
      setChallenge(result);
      setInfo(result.message);

      if (result.requires === 'pin') setShowPin(true);
      else if (result.requires === 'otp') setShowOtp(true);
      else if (result.requires === 'biometric') setShowPin(true);
      else if (result.requires === 'approval') {
        startPolling(result.challengeToken);
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const startPolling = (token) => {
    setInfo('High-risk login detected. The request has been sent to the owner for approval…');
    const timer = setInterval(async () => {
      try {
        const res = await checkStatus(token);
        if (res.status === 'approved') {
          clearInterval(timer);
          setInfo('Approved by owner. Redirecting…');
          navigate(from, { replace: true });
        } else if (res.status === 'rejected') {
          clearInterval(timer);
          setInfo('');
          setError('Your login was rejected by the owner.');
        }
      } catch (err) {
        clearInterval(timer);
        setError(err.response?.data?.message || 'Could not check approval status.');
      }
    }, 5000);
  };

  const handlePinSubmit = async (pin) => {
    setVerifying(true);
    setError('');
    try {
      await verifyPin(challenge.challengeToken, pin);
      setShowPin(false);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'PIN verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleOtpSubmit = async (otp) => {
    setVerifying(true);
    setError('');
    try {
      const result = await verifyOtp(challenge.challengeToken, otp);
      setShowOtp(false);
      if (result.requires === 'approval') {
        startPolling(result.challengeToken || challenge.challengeToken);
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'OTP verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleBiometric = async () => {
    setVerifying(true);
    try {
      await verifyBiometric(challenge.challengeToken);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Biometric verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <span className="auth-logo">◈</span>
          <h1>AI Digital Identity</h1>
          <p>Intelligent risk-based authentication</p>
        </div>

        {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert type="info">{info}</Alert>}

        {challenge?.deviceTrust?.isNewDevice && (
          <div className="warning-banner">
            <span className="warning-icon">⚠</span>
            <div>
              <strong>New device detected</strong>
              <p className="muted">
                We don't recognize this device ({challenge.deviceTrust.deviceType} · {challenge.deviceTrust.browser} ·{' '}
                {challenge.deviceTrust.os}). Extra verification is required for this sign-in.
              </p>
            </div>
          </div>
        )}
        {challenge?.riskLevel === 'high' && (
          <div className="warning-banner warn-high">
            <span className="warning-icon">⚠</span>
            <div>
              <strong>High-risk sign-in ({challenge.riskScore}/100)</strong>
              <p className="muted">This login scored high risk and will require OTP verification and owner approval.</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="field">
            <span>Email</span>
            <input
              className="input"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              className="input"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? 'Analyzing risk…' : 'Sign In'}
          </button>
        </form>

        <div className="quick-login">
          <span className="quick-login-divider">Quick demo login</span>
          <button
            className="btn btn-ghost btn-block"
            disabled={loading}
            onClick={() => performLogin('user@system.io', 'User@12345')}
          >
            ▶ Login as <strong>USER</strong>
          </button>
          <button
            className="btn btn-ghost btn-block"
            disabled={loading}
            onClick={() => performLogin('owner@system.io', 'Owner@12345')}
          >
            ▶ Login as <strong>OWNER</strong>
          </button>
        </div>

        <p className="auth-alt">
          New here? <Link to="/register">Create an account</Link>
        </p>
      </div>

      <OTPModal
        open={showOtp}
        title="Enter verification code"
        subtitle="A one-time code was sent to your email."
        onCancel={() => setShowOtp(false)}
        onSubmit={handleOtpSubmit}
        loading={verifying}
      />

      <OTPModal
        open={showPin}
        title="Enter your security PIN"
        subtitle="Your device is recognized. Confirm it is really you."
        minLength={4}
        maxLength={8}
        placeholder="4-8 digit PIN"
        onCancel={() => setShowPin(false)}
        onSubmit={handlePinSubmit}
        loading={verifying}
      />

      {loading && !showOtp && !showPin && <Spinner />}
    </div>
  );
}
