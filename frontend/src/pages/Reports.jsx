import { useEffect, useState, useCallback } from 'react';
import api from '../api/axios';
import StatCard from '../components/StatCard';
import Spinner from '../components/Spinner';
import Alert from '../components/Alert';
import { RiskDonut, StatusDonut, DeviceBar, LoginActivityLine, TrendArea } from '../components/Charts';

export default function Reports() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadType, setDownloadType] = useState('login_history');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/reports/overview');
      setOverview(data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load report overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const download = async (format) => {
    try {
      const res = await api.get('/reports/download', {
        params: { type: downloadType, format },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${downloadType}-${Date.now()}.${format === 'csv' ? 'csv' : 'json'}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Export failed.');
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="page-heading">
        <h2>Security Reports</h2>
        <p className="muted">Platform-wide insights across all accounts.</p>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      <div className="stat-grid">
        <StatCard label="Total Users" value={overview?.users?.total_users ?? 0} />
        <StatCard label="Blocked Accounts" value={overview?.users?.blocked_users ?? 0} tone="danger" />
        <StatCard label="Total Logins" value={overview?.logins?.total_logins ?? 0} />
        <StatCard label="High-Risk Logins" value={overview?.logins?.high_risk ?? 0} tone="warning" />
        <StatCard label="Failed Attempts" value={overview?.logins?.failed ?? 0} tone="danger" />
        <StatCard label="Avg Risk Score" value={overview?.logins?.avg_risk ?? 0} />
      </div>

      <section className="card">
        <h3>Analytics</h3>
        <div className="chart-grid">
          <RiskDonut data={overview?.riskLevelBreakdown} title="Risk Distribution" />
          <StatusDonut data={overview?.statusBreakdown} title="Successful vs Failed Login" />
          <DeviceBar data={overview?.deviceBreakdown} title="Device Type" />
          <LoginActivityLine data={overview?.loginActivity} title="Login Activity" />
        </div>
        <TrendArea data={overview?.riskTrend} title="Risk Trend (14 days)" />
      </section>

      <div className="report-grid">
        <section className="card">
          <h3>Top Locations</h3>
          <ul className="simple-list">
            {overview?.topLocations?.map((loc, i) => (
              <li key={i}>
                <span>{loc.city}, {loc.country}</span>
                <strong>{loc.total}</strong>
              </li>
            ))}
            {(!overview?.topLocations || overview.topLocations.length === 0) && <p className="muted">No data.</p>}
          </ul>
        </section>

        <section className="card">
          <h3>Devices</h3>
          <ul className="simple-list">
            {overview?.deviceBreakdown?.map((d, i) => (
              <li key={i}>
                <span>{d.device_type}</span>
                <strong>{d.total}</strong>
              </li>
            ))}
            {(!overview?.deviceBreakdown || overview.deviceBreakdown.length === 0) && <p className="muted">No data.</p>}
          </ul>
        </section>
      </div>

      <section className="card">
        <h3>Export Data</h3>
        <div className="export-row">
          <select className="input" value={downloadType} onChange={(e) => setDownloadType(e.target.value)}>
            <option value="login_history">Login History</option>
            <option value="risk_reports">Risk Reports</option>
            <option value="audit_logs">Audit Logs</option>
          </select>
          <button className="btn btn-primary" onClick={() => download('json')}>Export JSON</button>
          <button className="btn btn-ghost" onClick={() => download('csv')}>Export CSV</button>
        </div>
        <p className="muted">Audit activity (last 7 days): <strong>{overview?.auditLast7Days ?? 0}</strong> events</p>
      </section>
    </div>
  );
}
