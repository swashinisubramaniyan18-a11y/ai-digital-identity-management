import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';

const RISK_COLORS = { low: '#22c55e', medium: '#f59e0b', high: '#ef4444' };
const PALETTE = ['#22d3ee', '#f59e0b', '#a78bfa', '#34d399', '#60a5fa', '#f472b6', '#fbbf24', '#94a3b8'];

const tooltipStyle = {
  background: 'var(--card-bg, #fff)',
  border: '1px solid var(--border, #e5e7eb)',
  borderRadius: '8px',
  fontSize: '13px',
};

function normalizeRisk(data = []) {
  const levels = { low: 'Low', medium: 'Medium', high: 'High' };
  const map = {};
  data.forEach((d) => {
    const key = levels[d.risk_level] ? levels[d.risk_level] : d.name || d.risk_level;
    map[key] = (map[key] || 0) + Number(d.total ?? d.value ?? 0);
  });
  return ['Low', 'Medium', 'High']
    .filter((k) => map[k])
    .map((name) => ({ name, value: map[name], color: RISK_COLORS[name.toLowerCase()] }));
}

export function RiskDonut({ data, title = 'Risk Level Distribution' }) {
  const rows = normalizeRisk(data);
  return (
    <div className="chart-block">
      <h4>{title}</h4>
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2} stroke="none">
            {rows.map((r) => (
              <Cell key={r.name} fill={r.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GenericPie({ data, title }) {
  const rows = (data || []).map((d, i) => ({
    name: d.name ?? d.device_type ?? d.city ?? String(d.key ?? i),
    value: Number(d.value ?? d.total ?? 0),
    color: d.color || PALETTE[i % PALETTE.length],
  }));
  if (rows.length === 0) return <p className="muted">No data.</p>;
  return (
    <div className="chart-block">
      <h4>{title}</h4>
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" outerRadius={85} paddingAngle={2} stroke="none">
            {rows.map((r) => (
              <Cell key={r.name} fill={r.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendArea({ data, title = 'Risk Trend (14 days)' }) {
  const rows = (data || []).map((t) => ({
    day: t.day ? t.day.slice(5) : '',
    avg: t.avg_score,
    attempts: t.attempts,
  }));
  if (rows.length === 0) return <p className="muted">No data in the last 14 days.</p>;
  return (
    <div className="chart-block">
      <h4>{title}</h4>
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={rows}>
          <defs>
            <linearGradient id="riskGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.4} />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border, #e5e7eb)" />
          <XAxis dataKey="day" tick={{ fontSize: 12 }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Area type="monotone" dataKey="avg" name="Avg Risk" stroke="#22d3ee" strokeWidth={2} fill="url(#riskGrad)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const STATUS_COLORS = {
  success: '#22c55e',
  failed: '#ef4444',
  blocked: '#f59e0b',
  pending: '#94a3b8',
  pending_approval: '#f59e0b',
  verification_pending: '#60a5fa',
  approved: '#22c55e',
  unknown: '#94a3b8',
};

const STATUS_LABELS = {
  success: 'Successful',
  approved: 'Approved',
  failed: 'Failed',
  blocked: 'Blocked',
  pending: 'Pending',
  pending_approval: 'Pending Approval',
  verification_pending: 'Verifying',
  unknown: 'Unknown',
};

export function StatusDonut({ data, title = 'Successful vs Failed Login' }) {
  const map = {};
  (data || []).forEach((d) => {
    const key = STATUS_LABELS[d.status] || d.status || 'Unknown';
    const isSuccess = ['success', 'approved'].includes(d.status);
    const bucket = isSuccess ? 'Successful' : d.status === 'failed' ? 'Failed' : key;
    map[bucket] = (map[bucket] || 0) + Number(d.total ?? d.value ?? 0);
  });
  const rows = Object.entries(map).map(([name, value]) => ({
    name,
    value,
    color: name === 'Successful' ? STATUS_COLORS.success : name === 'Failed' ? STATUS_COLORS.failed : STATUS_COLORS.pending,
  }));
  if (rows.length === 0) return <p className="muted">No data.</p>;
  return (
    <div className="chart-block">
      <h4>{title}</h4>
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2} stroke="none">
            {rows.map((r) => (
              <Cell key={r.name} fill={r.color} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DeviceBar({ data, title = 'Device Type' }) {
  const rows = (data || []).map((d) => ({
    name: d.device_type || 'Unknown',
    logins: Number(d.total ?? d.value ?? 0),
  }));
  if (rows.length === 0) return <p className="muted">No data.</p>;
  return (
    <div className="chart-block">
      <h4>{title}</h4>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border, #e5e7eb)" />
          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="logins" name="Logins" fill="#22d3ee" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LoginActivityLine({ data, title = 'Login Activity' }) {
  const rows = (data || []).map((d) => ({
    day: d.day ? d.day.slice(5) : '',
    successful: Number(d.successful ?? 0),
    blocked: Number(d.other ?? d.failed ?? 0),
  }));
  if (rows.length === 0) return <p className="muted">No activity in the last 14 days.</p>;
  return (
    <div className="chart-block">
      <h4>{title}</h4>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border, #e5e7eb)" />
          <XAxis dataKey="day" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend />
          <Line type="monotone" dataKey="successful" name="Successful" stroke="#22c55e" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="blocked" name="Blocked/Failed" stroke="#ef4444" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
