export default function StatCard({ label, value, sub, tone = '' }) {
  return (
    <div className={`stat-card ${tone ? `stat-${tone}` : ''}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {sub && <p className="stat-sub">{sub}</p>}
    </div>
  );
}
