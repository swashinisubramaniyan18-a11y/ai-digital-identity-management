import { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import RiskBadge from '../components/RiskBadge';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';

export default function OwnerApproval() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/approval/pending');
      setRequests(data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load pending approvals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (id, decision, note) => {
    setBusyId(id);
    setError('');
    try {
      await api.post(`/approval/${id}/decide`, { decision, note });
      setRequests((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to process request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="page-heading">
        <h2>Owner Approval Dashboard</h2>
        <p className="muted">High-risk sign-ins blocked until you decide. Approve only requests you recognize.</p>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      {loading ? (
        <Spinner />
      ) : requests.length === 0 ? (
        <section className="card"><p className="muted pad">No pending approval requests.</p></section>
      ) : (
        <div className="approval-grid">
          {requests.map((r) => (
            <div key={r.id} className="card approval-card">
              <div className="card-head">
                <div>
                  <strong>{r.full_name}</strong>
                  <p className="muted">{r.email}</p>
                </div>
                <RiskBadge level={r.risk_level} score={r.risk_score} />
              </div>

              <div className="approval-details">
                <p>🕒 {new Date(r.login_timestamp).toLocaleString()}</p>
                <p>⌁ {r.device_type} · {r.browser} · {r.os}</p>
                <p>⌖ {r.location_city}, {r.location_country} · IP {r.ip_address}</p>
              </div>

              {r.note && <p className="approval-note">{r.note}</p>}

              <div className="approval-actions">
                <button
                  className="btn btn-success"
                  disabled={busyId === r.id}
                  onClick={() => decide(r.id, 'approve')}
                >
                  ✓ Approve
                </button>
                <button
                  className="btn btn-danger"
                  disabled={busyId === r.id}
                  onClick={() => decide(r.id, 'reject', 'Rejected by owner')}
                >
                  ✕ Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
