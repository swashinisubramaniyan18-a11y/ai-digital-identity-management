import { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import RiskBadge from '../components/RiskBadge';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';
import { RiskDonut } from '../components/Charts';
import { useAuth } from '../context/AuthContext';

function RiskBar({ score, level }) {
  return (
    <div className="risk-meter-lg">
      <div className={`risk-meter-fill risk-${level}`} style={{ width: `${score}%` }} />
      <span className="risk-score-num">{score}</span>
    </div>
  );
}

export default function RiskScorePage() {
  const { user } = useAuth();
  const isOwner = user?.isOwner;
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [allReports, setAllReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const calls = [
        api.get('/risk/current'),
        api.get('/risk/history'),
      ];
      if (isOwner) calls.push(api.get('/risk/all'));
      const [currentRes, historyRes, allRes] = await Promise.all(calls);
      setCurrent(currentRes.data.data);
      setHistory(historyRes.data.data);
      if (allRes) setAllReports(allRes.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load risk data.');
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Spinner />;

  const latest = current?.latest;

  return (
    <div>
      <div className="page-heading">
        <h2>Risk Score</h2>
        <p className="muted">AI + Rule-Based risk analysis of every sign-in.</p>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      <div className="stat-grid">
        <div className="stat-card stat-primary"><p className="stat-label">Total Reports</p><p className="stat-value">{current?.stats?.total ?? 0}</p></div>
        <div className="stat-card stat-success"><p className="stat-label">Low</p><p className="stat-value">{current?.stats?.low_count ?? 0}</p></div>
        <div className="stat-card stat-warning"><p className="stat-label">Medium</p><p className="stat-value">{current?.stats?.medium_count ?? 0}</p></div>
        <div className="stat-card stat-danger"><p className="stat-label">High</p><p className="stat-value">{current?.stats?.high_count ?? 0}</p></div>
      </div>

      <section className="card">
        <div className="card-head">
          <h3>Latest Risk Report</h3>
          <RiskBadge level={latest?.risk_level} score={latest?.risk_score} />
        </div>
        {latest ? (
          <>
            <RiskBar score={latest.risk_score} level={latest.risk_level} />
            <p className="muted">
              Suggested action: <strong>{latest.suggested_action}</strong> · {new Date(latest.created_at).toLocaleString()}
            </p>
            <h4>Contributing factors</h4>
            <div className="factor-list">
              {latest.risk_factors?.map((f) => (
                <span key={f.code} className={`factor-chip ${f.points > 0 ? 'factor-plus' : 'factor-minus'}`}>
                  {f.label} ({f.points > 0 ? '+' : ''}{f.points})
                </span>
              ))}
              {(!latest.risk_factors || latest.risk_factors.length === 0) && <p className="muted">No factors recorded.</p>}
            </div>
          </>
        ) : (
          <p className="muted">No risk report yet.</p>
        )}
      </section>

      <section className="card">
        <h3>Risk Score History</h3>
        <div className="history-chart">
          {history.map((h) => (
            <div key={h.id} className="history-bar-wrap" title={`${h.risk_level} · ${h.risk_score}`}>
              <div className={`history-bar risk-${h.risk_level}`} style={{ height: `${h.risk_score}%` }} />
            </div>
          ))}
          {history.length === 0 && <p className="muted">No history yet.</p>}
        </div>
        <RiskDonut
          data={[
            { risk_level: 'low', total: current?.stats?.low_count ?? 0 },
            { risk_level: 'medium', total: current?.stats?.medium_count ?? 0 },
            { risk_level: 'high', total: current?.stats?.high_count ?? 0 },
          ]}
          title="Your Risk Breakdown"
        />
      </section>

      {isOwner && (
        <section className="card">
          <h3>All Risk Reports (System)</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>When</th>
                  <th>Score</th>
                  <th>Level</th>
                  <th>Factors</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {allReports.map((r) => (
                  <tr key={r.id}>
                    <td>{r.full_name} <span className="muted">({r.email})</span></td>
                    <td>{new Date(r.created_at).toLocaleString()}</td>
                    <td>{r.risk_score}</td>
                    <td><RiskBadge level={r.risk_level} score={r.risk_score} /></td>
                    <td>{Array.isArray(r.risk_factors) ? r.risk_factors.length : 0}</td>
                    <td>{r.suggested_action}</td>
                  </tr>
                ))}
                {allReports.length === 0 && (
                  <tr><td colSpan="6" className="muted pad">No risk reports across the system yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
