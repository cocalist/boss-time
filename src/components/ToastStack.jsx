import React from 'react';

export default function ToastStack({
  toasts,
  iconSrc,
  onCutBoss,
  onMissBoss,
  onDismissToast
}) {
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`win-toast-card toast-popup${t.isSpawnAlert ? ' has-actions' : ''}${t.closing ? ' closing' : ''}`}
        >
          <div className="win-toast-top">
            <div className="win-toast-icon">
              <img src={iconSrc} alt="" />
            </div>
            <div className="win-toast-text">
              <div className="win-toast-title">{t.title || 'BOSS TIME'}</div>
              {t.line1 && <div className="win-toast-line">{t.line1}</div>}
              {t.line2 && <div className="win-toast-line sub">{t.line2}</div>}
            </div>
            {t.isSpawnAlert && (
              <button
                type="button"
                className="win-toast-close"
                aria-label="알림 닫기"
                onClick={() => onDismissToast?.(t.id)}
              >
                ×
              </button>
            )}
          </div>

          {t.isSpawnAlert && t.bossId && (
            <div className="win-toast-actions">
              <button
                type="button"
                className="btn btn-cut toast-action-btn"
                onClick={() => {
                  onCutBoss?.(t.bossId);
                  onDismissToast?.(t.id);
                }}
              >
                컷
              </button>
              <button
                type="button"
                className="btn btn-miss toast-action-btn"
                onClick={() => {
                  onMissBoss?.(t.bossId);
                  onDismissToast?.(t.id);
                }}
              >
                멍
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
