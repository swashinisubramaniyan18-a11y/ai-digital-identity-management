export default function Alert({ type = 'info', children, onClose }) {
  const icons = { error: '✖', success: '✓', warning: '⚠', info: 'ℹ' };
  return (
    <div className={`alert alert-${type}`}>
      <span className="alert-icon">{icons[type] || 'ℹ'}</span>
      <span className="alert-text">{children}</span>
      {onClose && (
        <button className="alert-close" onClick={onClose} aria-label="Dismiss">✕</button>
      )}
    </div>
  );
}
