import React from 'react';

export default function ToastStack({ toasts, iconSrc }) {
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`win-toast-card toast-popup${t.closing ? ' closing' : ''}`}>
          <div className="win-toast-icon">
            <img src={iconSrc} alt="" />
          </div>
          <div className="win-toast-text">
            <div className="win-toast-title">BOSS TIME</div>
            <div className="win-toast-line">{t.line1}</div>
            <div className="win-toast-line sub">{t.line2}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
