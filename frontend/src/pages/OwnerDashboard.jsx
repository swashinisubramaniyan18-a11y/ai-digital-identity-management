import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import StatCard from '../components/StatCard';
import RiskBadge from '../components/RiskBadge';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';

export default function OwnerDashboard() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [sysRes, usersRes] = await Promise.all([
        api.get('/history/system-stats'),
        api.get('/users'),
      ]);
      setStats(sysRes.data.data);
      setUsers(usersRes.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="page-heading">
        <div className="owner-hero">
          <span className="owner-hero-badge">Admin</span>
          <div>
            <h2>Owner Admin Dashboard</h2>
            <p className="muted">System overview — users, risk activity, and pending approvals.</p>
          </div>
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      <div className="stat-grid">
        <StatCard label="Total Users" value={stats?.totalUsers ?? 0} tone="primary" />
        <StatCard label="Total Sign-ins" value={stats?.totalLogins ?? 0} tone="success" />
        <StatCard label="High Risk" value={stats?.highRiskCount ?? 0} tone="danger" />
        <StatCard label="Pending Approvals" value={stats?.pendingApprovals ?? 0} tone="warning" />
      </div>

      <div className="owner-quick-actions">
        <Link to="/approval" className="card owner-action-card">
          <span className="owner-action-icon">&#10003;</span>
          <div>
            <strong>Pending Approvals</strong>
            <p className="muted">{stats?.pendingApprovals ?? 0} waiting</p>
          </div>
        </Link>
        <Link to="/reports" className="card owner-action-card">
          <span className="owner-action-icon">&#9634;</span>
          <div>
            <strong>Reports</strong>
            <p className="muted">View analytics</p>
          </div>
        </Link>
        <Link to="/users" className="card owner-action-card">
          <span className="owner-action-icon">&#9787;</span>
          <div>
            <strong>Manage Users</strong>
            <p className="muted">{users.length} registered</p>
          </div>
        </Link>
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <h3>Recent Sign-ins (System)</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>When</th>
                  <th>Device</th>
                  <th>Location</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats?.recentActivity?.map((h) => (
                  <tr key={h.id}>
                    <td>{h.full_name}</td>
                    <td>{new Date(h.login_timestamp).toLocaleString()}</td>
                    <td>{h.device_type} · {h.browser}</td>
                    <td>{h.location_city}, {h.location_country}</td>
                    <td>
                      <span className={`status-dot status-${h.status}`} />
                      {h.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(!stats?.recentActivity || stats.recentActivity.length === 0) && (
            <p className="muted pad">No sign-in activity yet.</p>
          )}
        </section>

        <section className="card">
          <h3>Registered Users</h3>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.full_name}</td>
                    <td>{u.email}</td>
                    <td>
                      {u.is_owner ? (
                        <span className="chip chip-blue">Owner</span>
                      ) : (
                        <span className="chip" style={{ background: 'rgba(138,151,179,0.15)', color: '#8a97b3' }}>User</span>
                      )}
                    </td>
                    <td>
                      <span className={`status-dot status-${u.account_status === 'active' ? 'success' : 'failed'}`} />
                      {u.account_status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
