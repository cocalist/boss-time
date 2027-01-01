import React from 'react';

export default function PresenceTicker({
  users,
  hideTicker = false,
  tickerMaxWidth = 530
}) {
  const count = users.length;
  // Duplicate items for seamless infinite marquee loop
  const trackItems = [...users, ...users];

  return (
    <div className="presence-bar" title="현재 접속 중인 인원">
      <div className="presence-count tabular" title={`현재 접속 중 ${count}명`}>
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        <span>{count}</span>
      </div>

      <div
        className={`presence-ticker-wrap${hideTicker ? ' is-crowded-out' : ''}`}
        style={{
          maxWidth: `${Math.max(0, Math.min(530, Math.round(tickerMaxWidth)))}px`
        }}
      >
        <div className="presence-ticker-track">
          {trackItems.map((u, idx) => (
            <span
              key={`${u.id}_${idx}`}
              className={`presence-chip${u.status === 'away' ? ' is-away' : ''}`}
              title={`${u.name} · ${u.status === 'away' ? '자리비움' : '활성화'}`}
            >
              <span className={`presence-dot ${u.status}`} />
              <span className="presence-name">{u.name}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
