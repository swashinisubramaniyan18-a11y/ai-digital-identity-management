export default function TrustMeter({ score = 0, label }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const level = clamped >= 70 ? 'high' : clamped >= 40 ? 'medium' : 'low';

  return (
    <div className="trust-meter">
      <div className="trust-meter-head">
        <span className={`trust-label tl-${level}`}>
          {label || (clamped >= 70 ? 'Trusted Device' : clamped >= 40 ? 'Known Device' : 'Unknown Device')}
        </span>
        <span className="trust-score-num">{clamped}</span>
      </div>
      <div className="trust-meter-track">
        <div className={`trust-meter-fill tm-${level}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}
