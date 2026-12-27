import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GRADE_META, findItemByName, getItemIconUrls } from '../data/catalog';
import { formatDateISO, formatHMS, formatNumber } from '../utils/time';
import AutocompletePortal from './AutocompletePortal';
import DoubleClickField from './DoubleClickField';
import HoldWaterButton from './HoldWaterButton';
import ItemArt from './ItemArt';

function DiamondIcon() {
  return (
    <svg className="tt-dia-icon" width="12" height="12" viewBox="0 0 24 24" fill="none">
      <polygon points="12 2 22 9 12 22 2 9" fill="#60A5FA" stroke="#BFDBFE" strokeWidth="1.4" />
      <polyline points="2 9 12 12 22 9" stroke="#DBEAFE" strokeWidth="1.2" />
    </svg>
  );
}

export function extractParticipantsFromMemo(memo) {
  const raw = String(memo || '').trim();
  if (!raw) return [];

  // Only text before the first '/' is treated as participant user names;
  // everything after the first '/' is plain memo text.
  const slashIdx = raw.indexOf('/');
  const usersPart = (slashIdx >= 0 ? raw.slice(0, slashIdx) : raw).trim();
  if (!usersPart) return [];

  const names = usersPart
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return [...new Set(names)];
}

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
          const cat = findItemByName(n);
          const urls = cat ? getItemIconUrls(cat) : { primary: '', fallback: '' };
          return {
            label: n,
            color: cat ? (GRADE_META[cat.g] || GRADE_META.common).color : null,
            iconUrl: urls.primary,
            fallbackIconUrl: urls.fallback
          };
        }),
    [settlements]
  );

  const getParticipantCandidates = useCallback(
    (q) => {
      const tokens = new Set();
      settlements.forEach((s) => {
        extractParticipantsFromMemo(s.memo).forEach((name) => tokens.add(name));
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
              <span className="metric-value metric-dia-val">
                <DiamondIcon />
                <span>{pendingSum.toLocaleString('ko-KR')}</span>
              </span>
            </div>
            <div className="metric-item">
              <span className="metric-label">기간 정산 합계</span>
              <span className="metric-value accent metric-dia-val">
                <DiamondIcon />
                <span>{totalSum.toLocaleString('ko-KR')}</span>
              </span>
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

const SLOT_ITEM_HEIGHT = 22;
const SLOT_DURATION_MS = 1450;

function buildSlotReel(candidates, winner, prevWinner) {
  const reelLen = candidates.length === 1 ? 8 : 18;
  const reel = [];
  let last = '';

  for (let i = 0; i < reelLen - 1; i += 1) {
    if (i === 0 && prevWinner && candidates.includes(prevWinner)) {
      reel.push(prevWinner);
      last = prevWinner;
      continue;
    }
    if (candidates.length === 1) {
      reel.push(candidates[0]);
      last = candidates[0];
      continue;
    }
    const pool = candidates.filter((c) => c !== last);
    // Avoid matching final winner right before landing
    const finalPool =
      i === reelLen - 2 && pool.length > 1 ? pool.filter((c) => c !== winner) : pool;
    const pick = finalPool[Math.floor(Math.random() * finalPool.length)] || candidates[0];
    reel.push(pick);
    last = pick;
  }

  reel.push(winner);
  return reel;
}

export default function SettlementView({
  filteredSettlements,
  onUpdateMemo,
  onUpdateAmount,
  onSetWinner,
  onToggleSettled,
  onChangeBossStage
}) {
  const [slotMap, setSlotMap] = useState({});
  const slotTimersRef = useRef({});
  const slotRafsRef = useRef({});

  const clearSlotFor = useCallback((id) => {
    if (slotTimersRef.current[id]) {
      clearTimeout(slotTimersRef.current[id]);
      delete slotTimersRef.current[id];
    }
    if (slotRafsRef.current[id]) {
      cancelAnimationFrame(slotRafsRef.current[id]);
      delete slotRafsRef.current[id];
    }
    setSlotMap((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  useEffect(() => {
    return () => {
      Object.values(slotTimersRef.current).forEach(clearTimeout);
      Object.values(slotRafsRef.current).forEach(cancelAnimationFrame);
    };
  }, []);

  const handleDiceRoll = (item) => {
    if (item.settled) return;
    if (slotMap[item.id]?.spinning) return;

    const candidates = extractParticipantsFromMemo(item.memo);
    if (candidates.length === 0) {
      onSetWinner(item.id, '후보 없음');
      return;
    }

    const finalWinner = candidates[Math.floor(Math.random() * candidates.length)];
    const reel = buildSlotReel(candidates, finalWinner, item.winner);
    const rollKey = Date.now();

    clearSlotFor(item.id);

    setSlotMap((prev) => ({
      ...prev,
      [item.id]: { reel, active: false, spinning: true, rollKey }
    }));

    // Trigger CSS transition on next painted frame for smooth ease-out deceleration
    slotRafsRef.current[item.id] = requestAnimationFrame(() => {
      slotRafsRef.current[item.id] = requestAnimationFrame(() => {
        setSlotMap((prev) =>
          prev[item.id]?.rollKey === rollKey
            ? { ...prev, [item.id]: { ...prev[item.id], active: true } }
            : prev
        );
      });
    });

    slotTimersRef.current[item.id] = setTimeout(() => {
      delete slotTimersRef.current[item.id];
      onSetWinner(item.id, finalWinner);
      setSlotMap((prev) => {
        if (prev[item.id]?.rollKey !== rollKey) return prev;
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }, SLOT_DURATION_MS + 40);
  };

  return (
    <div className="content-wrap settlement-wrap">
      <div className="settlement-list" id="settlementList">
        {filteredSettlements.length === 0 ? (
          <div className="empty-state">조건에 해당하는 정산 내역이 없습니다</div>
        ) : (
          filteredSettlements.map((item) => {
            const currentStage = item.bossStage || 'normal';
            const slot = slotMap[item.id];
            const isRolling = Boolean(slot?.spinning);
            return (
              <div key={item.id} className={`settle-card${item.settled ? ' done' : ''}`}>
                <div className="settle-row">
                  <div className="settle-time tabular settle-dim">
                    <span className="settle-time-date">{formatDateISO(item.killTime)}</span>
                    <span className="settle-time-hms">{formatHMS(item.killTime)}</span>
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

                  <div className="settle-main-col">
                    <div className="settle-top-line">
                      <div className="settle-top-left settle-dim">
                        <span className="settle-item-name">{item.itemName || '아이템 미지정'}</span>
                        <DoubleClickField
                          className="settle-amount-box"
                          prefix={<DiamondIcon />}
                          tabular
                          numericOnly
                          value={item.amount ? String(item.amount) : ''}
                          displayText={item.amount ? formatNumber(item.amount) : ''}
                          placeholder="0"
                          inputPlaceholder="숫자 입력"
                          onCommit={(val) => {
                            const n = Number(String(val).replace(/[^\d]/g, ''));
                            onUpdateAmount(item.id, n > 0 ? n : 0);
                          }}
                        />
                        <button
                          type="button"
                          className={`dice-btn${isRolling ? ' rolling' : ''}`}
                          disabled={item.settled || isRolling}
                          title={
                            item.settled
                              ? '정산 완료된 아이템은 주사위를 돌릴 수 없습니다'
                              : '참여자 랜덤 추첨'
                          }
                          aria-label="참여자 랜덤 추첨"
                          onClick={() => handleDiceRoll(item)}
                        >
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <rect x="3" y="3" width="18" height="18" rx="3" />
                            <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
                            <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
                            <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
                            <circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
                            <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
                          </svg>
                        </button>
                        {slot ? (
                          <div className="dice-slot-window" key={slot.rollKey}>
                            <div className="dice-slot-viewport">
                              <div
                                className={`dice-slot-reel${slot.active ? ' spun' : ''}`}
                                style={{
                                  transform: slot.active
                                    ? `translateY(-${(slot.reel.length - 1) * SLOT_ITEM_HEIGHT}px)`
                                    : 'translateY(0px)'
                                }}
                              >
                                {slot.reel.map((name, i) => (
                                  <span key={i} className="dice-slot-item">
                                    {name}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : (
                          item.winner && (
                            <span
                              className={`dice-winner-badge${item.winner === '후보 없음' ? ' empty' : ''}`}
                            >
                              {item.winner}
                            </span>
                          )
                        )}
                      </div>

                      <HoldWaterButton
                        className={`btn btn-settled${item.settled ? ' is-done' : ' is-pending'}`}
                        durationMs={item.settled ? 3000 : 1000}
                        title={
                          item.settled
                            ? '3초간 누르면 미정산 상태로 되돌립니다'
                            : '1초간 누르면 정산 완료 처리됩니다'
                        }
                        onComplete={() => {
                          clearSlotFor(item.id);
                          onToggleSettled(item.id);
                        }}
                      >
                        {item.settled ? '완료됨' : '미정산'}
                      </HoldWaterButton>
                    </div>
                    <DoubleClickField
                      className="settle-memo-box settle-dim"
                      value={item.memo}
                      displayText={item.memo}
                      placeholder="참여자1, 참여자2 / 메모"
                      onCommit={(val) => onUpdateMemo(item.id, val.trim())}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
