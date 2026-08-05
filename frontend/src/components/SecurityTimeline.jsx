function mapStatus(status) {
  const map = {
    success: 'Allowed — sign-in completed',
    approved: 'Allowed — approved by owner',
    failed: 'Denied — invalid credentials',
    blocked: 'Blocked — rejected/flagged',
    pending: 'Awaiting verification',
    pending_approval: 'Awaiting owner approval',
    verification_pending: 'Awaiting MFA verification',
  };
  return map[status] || status || 'Unknown';
}

export default function SecurityTimeline({ login }) {
  const factors = Array.isArray(login?.risk_factors) ? login.risk_factors : [];
  const isNewDevice = factors.some((f) => f.code === 'NEW_DEVICE');
  const isTrustedDevice = factors.some((f) => f.code === 'TRUSTED_DEVICE');
  const status = login?.status;
  const succeeded = ['success', 'approved'].includes(status);

  const stages = [
    {
      label: 'Login',
      detail: new Date(login?.login_timestamp || login?.created_at || Date.now()).toLocaleString(),
      state: 'done',
      icon: '◉',
    },
    {
      label: 'Context Collection',
      detail: [
        login?.device_type || 'Unknown device',
        login?.browser,
        login?.os,
        login?.ip_address,
        login?.location_city ? `${login.location_city}, ${login.location_country}` : null,
      ].filter(Boolean).join(' · ') || 'No context captured',
      state: 'done',
      icon: '▤',
    },
    {
      label: 'Device Check',
      detail: isNewDevice
        ? 'New device detected — not previously trusted'
        : isTrustedDevice
        ? 'Known trusted device recognized'
        : 'Device verified (browser/OS match)',
      state: isNewDevice ? 'warn' : 'done',
      icon: '⌁',
    },
    {
      label: 'AI Risk Analysis',
      detail: `Scored ${login?.risk_score ?? '?'}/100 (${(login?.risk_level || 'unknown').toUpperCase()})` +
        (factors.length ? ` — ${factors.map((f) => f.label).join(', ')}` : ''),
      state: login?.risk_level === 'high' ? 'warn' : login?.risk_level === 'medium' ? 'warn' : 'done',
      icon: '◈',
    },
    {
      label: 'Access Decision',
      detail: mapStatus(status),
      state: succeeded ? 'done' : ['failed', 'blocked'].includes(status) ? 'fail' : 'warn',
      icon: succeeded ? '✓' : ['failed', 'blocked'].includes(status) ? '✕' : '•',
    },
  ];

  return (
    <div className="security-timeline">
      {stages.map((stage, i) => (
        <div key={stage.label} className="timeline-item">
          <div className={`timeline-node tl-${stage.state}`}>
            <span className="timeline-icon">{stage.icon}</span>
            {i < stages.length - 1 && <span className="timeline-line" />}
          </div>
          <div className="timeline-body">
            <strong>{stage.label}</strong>
            <p className="muted">{stage.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
