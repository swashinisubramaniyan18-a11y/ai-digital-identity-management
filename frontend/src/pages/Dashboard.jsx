import { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/StatCard';
import RiskBadge from '../components/RiskBadge';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';
import SecurityTimeline from '../components/SecurityTimeline';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [risk, setRisk] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [errorStatus, setErrorStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError('');
    setErrorStatus(null);
    try {
      const [statsRes, riskRes, historyRes] = await Promise.all([
        api.get('/history/stats'),
        api.get('/risk/current'),
        api.get('/history', { params: { limit: 8 } }),
      ]);
      setStats(statsRes.data.data);
      setRisk(riskRes.data.data);
      setHistory(historyRes.data.data.rows);
    } catch (err) {
      setErrorStatus(err.response?.status || null);
      setError(err.response?.data?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Spinner />;

  const latestLogin = history?.[0];
  const factorCodes = (latestLogin?.risk_factors || []).map((f) => f.code);
  const isNewDevice = risk?.deviceTrust?.isNewDevice || factorCodes.includes('NEW_DEVICE');
  const latestRiskFactors = risk?.latest?.risk_factors || [];

  return (
    <div>
      <div className="page-heading">
        <h2>Welcome back, {user?.fullName}</h2>
        <p className="muted">Your identity is protected by the AI risk engine.</p>
      </div>

      {error && (
        <Alert type="error" onClose={() => setError('')}>
          {errorStatus === 429
            ? 'Too many requests from this network. Please wait a minute and try again.'
            : error}
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={load}>
            Retry
          </button>
        </Alert>
      )}

      {isNewDevice && (
        <div className="warning-banner">
          <span className="warning-icon">⚠</span>
          <div>
            <strong>New device detected</strong>
            <p className="muted">
              Your most recent sign-in came from a device we have not seen before
              {latestLogin?.device_type ? ` (${latestLogin.device_type} · ${latestLogin.browser} · ${latestLogin.os})` : ''}.
              This device has not been added to your trusted devices yet.
            </p>
          </div>
        </div>
      )}

      <div className="stat-grid">
        <StatCard label="Total Sign-ins" value={stats?.total ?? 0} tone="primary" />
        <StatCard label="Successful" value={stats?.successCount ?? 0} tone="success" />
        <StatCard label="Blocked Attempts" value={stats?.blockedCount ?? 0} tone="danger" />
        <StatCard label="Last 7 days" value={stats?.last7 ?? 0} />
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-head">
            <h3>Latest Risk Assessment</h3>
            <RiskBadge level={risk?.latest?.risk_level} score={risk?.latest?.risk_score} />
          </div>
          {risk?.latest ? (
            <>
              <div className="risk-meter">
                <div
                  className={`risk-meter-fill risk-${risk.latest.risk_level}`}
                  style={{ width: `${risk.latest.risk_score}%` }}
                />
              </div>
              <p className="muted">
                Average risk: <strong>{risk.stats?.avg_score?.toFixed?.(1) ?? risk.stats?.avg_score}</strong> ·
                Low {risk.stats?.low_count ?? 0} · Medium {risk.stats?.medium_count ?? 0} · High {risk.stats?.high_count ?? 0}
              </p>
              <div className="factor-list">
                {latestRiskFactors.map((f) => (
                  <span key={f.code} className={`factor-chip ${f.points > 0 ? 'factor-plus' : 'factor-minus'}`}>
                    {f.label} ({f.points > 0 ? '+' : ''}{f.points})
                  </span>
                ))}
              </div>
              {isNewDevice && (
                <p className="factor-warning">
                  Contributing reason: <strong>New device</strong> (+25) — this sign-in was not recognized.
                </p>
              )}
            </>
          ) : (
            <p className="muted">No risk reports yet. Sign in to generate your first assessment.</p>
          )}
        </section>

        <section className="card">
          <h3>Recent Sign-ins</h3>
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Device</th>
                <th>Location</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {history?.map((h) => (
                <tr key={h.id}>
                  <td>{new Date(h.login_timestamp).toLocaleString()}</td>
                  <td>{h.device_type} · {h.browser}</td>
                  <td>{h.location_city}, {h.location_country}</td>
                  <td><RiskBadge level={h.risk_level} score={h.risk_score} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {(!history || history.length === 0) && <p className="muted">No sign-ins recorded yet.</p>}
        </section>
      </div>

      {latestLogin && (
        <section className="card">
          <h3>Security Timeline — Latest Sign-in</h3>
          <SecurityTimeline login={latestLogin} />
        </section>
      )}
    </div>
  );
}
