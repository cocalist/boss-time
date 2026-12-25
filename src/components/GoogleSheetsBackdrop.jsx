import React from 'react';

const COLS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const ROWS = Array.from({ length: 65 }, (_, i) => i + 1);

export default function GoogleSheetsBackdrop() {
  return (
    <div className="gs-backdrop" aria-hidden="true">
      <div className="gs-top-chrome">
        <div className="gs-header-row">
          <div className="gs-sheet-icon">
            <svg width="30" height="30" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
              <rect x="4" y="3" width="28" height="30" rx="4" fill="#0F9D58" />
              <path d="M23 3 L32 12 L25 12 C23.9 12 23 11.1 23 10 Z" fill="#87CEAC" />
              <rect x="9" y="15" width="18" height="12" rx="1" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
              <line x1="9" y1="21" x2="27" y2="21" stroke="#FFFFFF" strokeWidth="1.6" />
              <line x1="16" y1="15" x2="16" y2="27" stroke="#FFFFFF" strokeWidth="1.6" />
            </svg>
          </div>

          <div className="gs-title-block">
            <div className="gs-title-line">
              <span className="gs-doc-title">제목 없는 스프레드시트</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="1.8" strokeLinejoin="round">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </div>
            <div className="gs-menu-line">
              <span>파일</span>
              <span>수정</span>
              <span>보기</span>
              <span>삽입</span>
              <span>서식</span>
              <span>데이터</span>
              <span>도구</span>
              <span>Gemini</span>
              <span>확장 프로그램</span>
              <span>도움말</span>
            </div>
          </div>
        </div>

        <div className="gs-toolbar-wrap">
          <div className="gs-toolbar-pill">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
            </svg>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 14L4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
            </svg>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 14l5-5-5-5" />
              <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
            </svg>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="1.8">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="1.8">
              <rect x="3" y="3" width="14" height="6" rx="1" />
              <path d="M17 6h2a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-7v4" />
              <rect x="10" y="15" width="4" height="6" rx="1" />
            </svg>
            <span className="gs-tb-item">
              100%{' '}
              <svg width="10" height="10" viewBox="0 0 24 24" fill="#444746">
                <polygon points="6 9 18 9 12 15" />
              </svg>
            </span>
            <span className="gs-tb-sep" />
            <span className="gs-tb-item">₩</span>
            <span className="gs-tb-item">%</span>
            <span className="gs-tb-item" style={{ fontSize: '11.5px' }}>.0←</span>
            <span className="gs-tb-item" style={{ fontSize: '11.5px' }}>.00→</span>
            <span className="gs-tb-item" style={{ fontSize: '12px' }}>123</span>
            <span className="gs-tb-sep" />
            <span className="gs-tb-item" style={{ gap: '10px' }}>
              기본값 ...{' '}
              <svg width="10" height="10" viewBox="0 0 24 24" fill="#444746">
                <polygon points="6 9 18 9 12 15" />
              </svg>
            </span>
            <span className="gs-tb-sep" />
            <span className="gs-tb-item">−</span>
            <span className="gs-tb-sizebox">10</span>
            <span className="gs-tb-item">+</span>
            <span className="gs-tb-sep" />
            <span className="gs-tb-item" style={{ fontWeight: 700, fontSize: '14px' }}>B</span>
            <span className="gs-tb-item" style={{ fontStyle: 'italic', fontFamily: 'Georgia, serif', fontSize: '14px' }}>I</span>
            <span className="gs-tb-item" style={{ textDecoration: 'line-through', fontSize: '14px' }}>S</span>
            <span className="gs-tb-a">A</span>
            <span className="gs-tb-sep" />
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="1.8">
              <path d="M19 11l-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11z" />
              <path d="M20 14s2 2.2 2 3.5a2 2 0 0 1-4 0c0-1.3 2-3.5 2-3.5z" fill="#444746" />
            </svg>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#444746" strokeWidth="1.8">
              <rect x="3" y="3" width="18" height="18" />
              <line x1="12" y1="3" x2="12" y2="21" />
              <line x1="3" y1="12" x2="21" y2="12" />
            </svg>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9AA0A6" strokeWidth="1.8">
              <rect x="3" y="4" width="18" height="16" />
              <path d="M8 12h8M11 9l-3 3 3 3M13 9l3 3-3 3" />
            </svg>
            <span className="gs-tb-sep" />
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#444746">
              <circle cx="12" cy="5" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="12" cy="19" r="2" />
            </svg>
          </div>
        </div>

        <div className="gs-formula-bar">
          <div className="gs-name-box">
            <span>A1</span>
            <svg width="9" height="9" viewBox="0 0 24 24" fill="#444746">
              <polygon points="6 9 18 9 12 15" />
            </svg>
          </div>
          <div className="gs-fx">fx</div>
        </div>
      </div>

      <div className="gs-grid-area">
        <div className="gs-col-header-row">
          <div className="gs-corner" />
          {COLS.map((ch, idx) => (
            <div key={ch} className={`gs-col-cell${idx === 0 ? ' active-col' : ''}`}>
              {ch}
            </div>
          ))}
        </div>

        <div className="gs-body-grid">
          <div className="gs-row-numbers">
            {ROWS.map((r) => (
              <div key={r} className={`gs-row-num${r === 1 ? ' active-row' : ''}`}>
                {r}
              </div>
            ))}
          </div>
          <div className="gs-cells-canvas">
            <div className="gs-active-a1" />
          </div>
        </div>
      </div>
    </div>
  );
}
