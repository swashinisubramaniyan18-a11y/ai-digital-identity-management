import { useState } from 'react';

export default function OTPModal({ open, title, subtitle, onCancel, onSubmit, loading, minLength = 6, maxLength = 6, placeholder = '6-digit code' }) {
  const [otp, setOtp] = useState('');

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (otp.length >= minLength && otp.length <= maxLength) onSubmit(otp);
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">{title || 'Enter verification code'}</h3>
        {subtitle && <p className="modal-subtitle">{subtitle}</p>}
        <form onSubmit={handleSubmit} className="modal-form">
          <input
            className="input otp-input"
            inputMode="numeric"
            maxLength={maxLength}
            placeholder={placeholder}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            autoFocus
          />
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={otp.length < minLength || otp.length > maxLength || loading}>
              {loading ? 'Verifying…' : 'Verify'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
