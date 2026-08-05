export default function RiskBadge({ level, score }) {
  const cls = `risk-badge risk-${level || 'unknown'}`;
  const label = level ? `${level.toUpperCase()}` : 'UNKNOWN';
  return (
    <span className={cls} title={`Risk score: ${score ?? '—'}`}>
      {score !== undefined && score !== null ? `${score} · ` : ''}{label}
    </span>
  );
}
