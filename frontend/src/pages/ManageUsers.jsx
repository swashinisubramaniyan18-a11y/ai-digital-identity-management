import { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';

export default function ManageUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/users');
      setUsers(data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleStatus = async (u) => {
    setBusyId(u.id);
    setError('');
    setInfo('');
    const nextStatus = u.account_status === 'blocked' ? 'active' : 'blocked';
    try {
      const { data } = await api.patch(`/users/${u.id}/status`, { status: nextStatus });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, account_status: data.data.account_status } : x)));
      setInfo(`${u.full_name}'s account ${nextStatus === 'active' ? 'unblocked' : 'blocked'}.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update account status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="page-heading">
        <h2>Manage Users</h2>
        <p className="muted">View all registered users and block / unblock accounts.</p>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
      {info && <Alert type="success" onClose={() => setInfo('')}>{info}</Alert>}

      {loading ? (
        <Spinner />
      ) : (
        <section className="card">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>TOTP</th>
                  <th>Member since</th>
                  <th>Action</th>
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
                    <td>{u.totp_enabled ? 'Enabled' : 'Disabled'}</td>
                    <td>{new Date(u.created_at).toLocaleDateString()}</td>
                    <td>
                      {!u.is_owner && (
                        <button
                          className={`btn btn-sm ${u.account_status === 'blocked' ? 'btn-success' : 'btn-danger'}`}
                          disabled={busyId === u.id}
                          onClick={() => toggleStatus(u)}
                        >
                          {busyId === u.id ? '…' : u.account_status === 'blocked' ? 'Unblock' : 'Block'}
                        </button>
                      )}
                      {u.is_owner && <span className="muted">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
