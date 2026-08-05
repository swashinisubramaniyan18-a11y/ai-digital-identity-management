import { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import RiskBadge from '../components/RiskBadge';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';

const STATUS_LABEL = {
  success: 'Success',
  approved: 'Approved',
  failed: 'Failed',
  blocked: 'Blocked',
  pending_approval: 'Awaiting approval',
  verification_pending: 'Verification',
  pending: 'Pending',
};

export default function LoginHistory() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/history', { params: { limit, offset } });
      setRows(data.data.rows);
      setTotal(data.data.total);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load login history.');
    } finally {
      setLoading(false);
    }
  }, [limit, offset]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.floor(offset / limit) + 1;

  return (
    <div>
      <div className="page-heading">
        <h2>Login History</h2>
        <p className="muted">Every sign-in attempt with full context, risk score and outcome.</p>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      <section className="card">
        {loading ? (
          <Spinner />
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Device</th>
                  <th>Browser / OS</th>
                  <th>Location</th>
                  <th>IP</th>
                  <th>Risk</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((h) => (
                  <tr key={h.id}>
                    <td>{new Date(h.login_timestamp).toLocaleString()}</td>
                    <td>{h.device_type} <span className="muted">({h.device_name})</span></td>
                    <td>{h.browser} · {h.os}</td>
                    <td>{h.location_city}, {h.location_country}</td>
                    <td>{h.ip_address}</td>
                    <td><RiskBadge level={h.risk_level} score={h.risk_score} /></td>
                    <td><span className={`status-dot status-${h.status}`} />{STATUS_LABEL[h.status] || h.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="muted pad">No login history recorded.</p>}
          </div>
        )}

        <div className="pagination">
          <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setOffset((page - 2) * limit)}>← Prev</button>
          <span className="muted">Page {page} of {totalPages} · {total} records</span>
          <button className="btn btn-ghost btn-sm" disabled={page >= totalPages} onClick={() => setOffset(page * limit)}>Next →</button>
        </div>
      </section>
    </div>
  );
}
