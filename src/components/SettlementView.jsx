import React, { useCallback, useMemo, useRef, useState } from 'react';
import { GRADE_META, ITEM_CATALOG } from '../data/catalog';
import { formatDateISO, formatHMS } from '../utils/time';
import AutocompletePortal from './AutocompletePortal';
import DoubleClickField from './DoubleClickField';
import ItemArt from './ItemArt';

function FilterAutocompleteInput({ label, value, onChange, getCandidates }) {
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [anchorRect, setAnchorRect] = useState(null);
  const wrapRef = useRef(null);

  const items = useMemo(() => {
    if (!open) return [];
    return getCandidates((value || '').trim().toLowerCase());
  }, [open, value, getCandidates]);

  const close = useCallback(() => setOpen(false), []);

  const openPortal = () => {
    if (wrapRef.current) setAnchorRect(wrapRef.current.getBoundingClientRect());
    setIdx(0);
    setOpen(true);
  };

  const commit = (chosen) => {
    onChange(chosen);
    setOpen(false);
  };

  return (
    <>
      <div className="filter-field" ref={wrapRef}>
        <span className="filter-field-label">{label}</span>
        <input
          type="text"
          value={value}
          placeholder="검색 / 선택"
          autoComplete="off"
          onFocus={openPortal}
          onChange={(e) => {
            onChange(e.target.value);
            openPortal();
          }}
          onKeyDown={(e) => {
            const hasList = open && items.length > 0;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) openPortal();
              else setIdx((p) => (p + 1) % items.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!open) openPortal();
              else setIdx((p) => (p - 1 + items.length) % items.length);
            } else if (e.key === 'Tab' && hasList) {
              e.preventDefault();
              const chosen = items[idx] || items[0];
              if (chosen) commit(chosen.label);
            } else if (e.key === 'Enter' && hasList) {
              e.preventDefault();
              const chosen = items[idx] || items[0];
              if (chosen) commit(chosen.label);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          onBlur={() => {
            setTimeout(() => setOpen(false), 130);
          }}
        />
      </div>

      <AutocompletePortal
        open={open}
        anchorRect={anchorRect}
        items={items}
        selectedIdx={idx}
        onSelect={commit}
        onClose={close}
      />
    </>
  );
}

export function SettlementFilterBar({ settlements, filters, onChangeFilter, onClearFilters }) {
  const getBossCandidates = useCallback(
    (q) =>
      [...new Set(settlements.map((s) => s.bossName))]
        .filter((n) => !q || n.toLowerCase().includes(q))
        .map((n) => {
          const found = settlements.find((x) => x.bossName === n);
          return { label: n, color: GRADE_META[found?.grade || 'heroic'].color };
        }),
    [settlements]
  );

  const getItemCandidates = useCallback(
    (q) =>
      [...new Set(settlements.map((s) => s.itemName).filter(Boolean))]
        .filter((n) => !q || n.toLowerCase().includes(q))
        .map((n) => {
          const cat = ITEM_CATALOG.find((i) => i.name === n);
          return { label: n, color: cat ? GRADE_META[cat.grade].color : null };
        }),
    [settlements]
  );

  const getParticipantCandidates = useCallback(
    (q) => {
      const tokens = new Set();
      settlements.forEach((s) => {
        (s.memo || '').split(/[\/,]/).forEach((t) => {
          const clean = t.trim();
          if (clean) tokens.add(clean);
        });
      });
      return [...tokens]
        .filter((t) => !q || t.toLowerCase().includes(q))
        .map((t) => ({ label: t }));
    },
    [settlements]
  );

  return (
    <div className="filter-bar">
      <div className="filter-grid">
        <FilterAutocompleteInput
          label="보스 이름"
          value={filters.boss}
          onChange={(v) => onChangeFilter('boss', v)}
          getCandidates={getBossCandidates}
        />
        <FilterAutocompleteInput
          label="아이템 이름"
          value={filters.item}
          onChange={(v) => onChangeFilter('item', v)}
          getCandidates={getItemCandidates}
        />
        <FilterAutocompleteInput
          label="참여자"
          value={filters.participant}
          onChange={(v) => onChangeFilter('participant', v)}
          getCandidates={getParticipantCandidates}
        />
        <button className="btn" type="button" onClick={onClearFilters}>
          초기화
        </button>
      </div>
    </div>
  );
}

export function SettlementDock({
  dateStart,
  dateEnd,
  onChangeDateStart,
  onChangeDateEnd,
  count,
  pendingSum,
  totalSum
}) {
  const [open, setOpen] = useState(true);
  const startInputRef = useRef(null);
  const endInputRef = useRef(null);

  const openPicker = (ref) => {
    if (!ref.current) return;
    if (typeof ref.current.showPicker === 'function') {
      try {
        ref.current.showPicker();
        return;
      } catch (_) {}
    }
    ref.current.click();
  };

  return (
    <div className={`settle-dock${open ? '' : ' dock-closed'}`}>
      <button
        className="kebab-btn"
        type="button"
        aria-label="정산 요약 열기/닫기"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="kebab-dot" />
        <span className="kebab-dot" />
        <span className="kebab-dot" />
      </button>

      <div className="settle-panel">
        <div className="settle-panel-inner">
          <div className="date-range-group">
            <button
              className="date-picker-btn"
              type="button"
              onClick={() => openPicker(startInputRef)}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span className="tabular">{dateStart}</span>
              <input
                ref={startInputRef}
                className="date-native-hidden"
                type="date"
                tabIndex={-1}
                value={dateStart}
                onChange={(e) => onChangeDateStart(e.target.value)}
              />
            </button>

            <span style={{ color: 'var(--metric-label-bright)' }}>~</span>

            <button
              className="date-picker-btn"
              type="button"
              onClick={() => openPicker(endInputRef)}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span className="tabular">{dateEnd}</span>
              <input
                ref={endInputRef}
                className="date-native-hidden"
                type="date"
                tabIndex={-1}
                value={dateEnd}
                onChange={(e) => onChangeDateEnd(e.target.value)}
              />
            </button>
          </div>

          <div className="summary-metrics tabular">
            <div className="metric-item">
              <span className="metric-label">건수</span>
              <span className="metric-value">{count}건</span>
            </div>
            <div className="metric-item">
              <span className="metric-label">미정산</span>
              <span className="metric-value">{pendingSum.toLocaleString('ko-KR')}</span>
            </div>
            <div className="metric-item">
              <span className="metric-label">기간 정산 합계</span>
              <span className="metric-value accent">{totalSum.toLocaleString('ko-KR')} 다이아</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const BOSS_STAGES = [
  { value: 'normal', label: '일반', cls: 'stage-normal' },
  { value: 'awakened', label: '각성', cls: 'stage-awakened' },
  { value: 'true_awakened', label: '진각성', cls: 'stage-true' }
];

export default function SettlementView({
  filteredSettlements,
  onUpdateMemo,
  onToggleSettled,
  onChangeBossStage
}) {
  return (
    <div className="content-wrap">
      <div className="settlement-list" id="settlementList">
        {filteredSettlements.length === 0 ? (
          <div className="empty-state">조건에 해당하는 정산 내역이 없습니다</div>
        ) : (
          filteredSettlements.map((item) => {
            const currentStage = item.bossStage || 'normal';
            return (
              <div key={item.id} className={`settle-card${item.settled ? ' done' : ''}`}>
                <div className="settle-row">
                  <div className="settle-time tabular settle-dim">
                    <span>{formatDateISO(item.killTime)}</span>
                    <span>{formatHMS(item.killTime)}</span>
                  </div>

                  <div className="settle-boss-col settle-dim">
                    <div className="settle-boss-wrap">
                      <span className="grade-dot" data-grade={item.grade || 'heroic'} />
                      <span className="settle-boss">{item.bossName}</span>
                      <span className="spawn-prob tabular">{item.prob ?? 100}%</span>
                    </div>
                    <div className="stage-btn-group" role="radiogroup" aria-label="보스 상태">
                      {BOSS_STAGES.map((st) => (
                        <button
                          key={st.value}
                          type="button"
                          className={`stage-btn ${st.cls}${currentStage === st.value ? ' active' : ''}`}
                          onClick={() => onChangeBossStage(item.id, st.value)}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="item-thumb-settle settle-dim">
                    <ItemArt itemName={item.itemName} size={58} />
                  </div>

                  <div className="settle-main-col settle-dim">
                    <div className="settle-top-line">
                      <span className="settle-item-name">{item.itemName || '아이템 미지정'}</span>
                      <span className="settle-amount tabular">
                        {Number(item.amount || 0).toLocaleString('ko-KR')} 다이아
                      </span>
                    </div>
                    <DoubleClickField
                      className="settle-memo-box"
                      value={item.memo}
                      displayText={item.memo}
                      placeholder="참여자 및 메모"
                      onCommit={(val) => onUpdateMemo(item.id, val.trim())}
                    />
                  </div>

                  <button
                    className="btn btn-settled"
                    type="button"
                    onClick={() => onToggleSettled(item.id)}
                  >
                    {item.settled ? '완료됨' : '미정산'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
