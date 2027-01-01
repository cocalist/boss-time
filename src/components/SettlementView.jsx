import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GRADE_META, findItemByName, getItemIconUrls, searchItems } from '../data/catalog';
import { useT } from '../i18n/translations';
import { formatDateISO, formatHMS, formatNumber, pad } from '../utils/time';

const GOLD_DICE_WAIT_MS = 3 * 24 * 3600 * 1000; // 3 days (72 hours)

function formatBidTimestamp(ms) {
  const d = new Date(ms);
  const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timePart = `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
  return `${datePart}  ${timePart}`;
}

function formatGoldCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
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

  // Split on commas, spaces, tabs, and line breaks identically before the first '/'
  const names = usersPart
    .split(/[,\s\u00A0]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return [...new Set(names)];
}

function loadSettleSearchHistory(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((s) => typeof s === 'string' && s.trim()) : [];
  } catch (_) {
    return [];
  }
}

function FilterAutocompleteInput({
  label,
  value,
  onChange,
  getCandidates,
  storageKey,
  popularTerms = [],
  seqTurnToken = 0
}) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [idx, setIdx] = useState(0);
  const [anchorRect, setAnchorRect] = useState(null);
  const [recentTerms, setRecentTerms] = useState(() =>
    storageKey ? loadSettleSearchHistory(storageKey) : []
  );
  const [slotIdx, setSlotIdx] = useState(0);
  const [slotAnimated, setSlotAnimated] = useState(false);
  const wrapRef = useRef(null);
  const blurGraceUntilRef = useRef(0);
  const lastProcessedTurnRef = useRef(seqTurnToken);

  const slotTerms = useMemo(() => {
    const pool = ['검색 / 선택', ...recentTerms.slice(0, 5), ...popularTerms];
    return [...new Set(pool)];
  }, [recentTerms, popularTerms]);

  // Shared sequential turn-based slot-machine ticker (보스 이름 -> 아이템 이름 -> 참여자)
  // Clicking & blurring NEVER resets or breaks the sequential order, and blur itself causes zero immediate jump.
  useEffect(() => {
    if (seqTurnToken === lastProcessedTurnRef.current) return;
    lastProcessedTurnRef.current = seqTurnToken;
    if (value || focused || slotTerms.length <= 1) return;
    if (Date.now() < blurGraceUntilRef.current) return;
    setSlotAnimated(true);
    setSlotIdx((prev) => (prev + 1) % slotTerms.length);
  }, [seqTurnToken, value, focused, slotTerms.length]);

  const recordTerm = useCallback(
    (term) => {
      const clean = String(term || '').trim();
      if (!clean || !storageKey) return;
      setRecentTerms((prev) => {
        const next = [clean, ...prev.filter((x) => x !== clean)].slice(0, 8);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch (_) {}
        return next;
      });
    },
    [storageKey]
  );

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
    recordTerm(chosen);
    setOpen(false);
  };

  const activeSlotText = slotTerms[slotIdx % slotTerms.length] || '검색 / 선택';
  const showSlotPlaceholder = !value && !focused;

  return (
    <>
      <div className="filter-field" ref={wrapRef}>
        <span className="filter-field-label">{label}</span>
        <div className="filter-input-slot-wrap">
          {showSlotPlaceholder && (
            <div className="sched-slot-placeholder is-filter-slot" aria-hidden="true">
              <span
                key={slotAnimated ? `${slotIdx}_${activeSlotText}` : 'static'}
                className={`sched-slot-item${slotAnimated ? ' is-animated' : ''}`}
              >
                {activeSlotText}
              </span>
            </div>
          )}
          <input
            type="text"
            value={value}
            placeholder={focused ? '검색 / 선택' : ''}
            autoComplete="off"
            onFocus={() => {
              setFocused(true);
              setSlotAnimated(false);
              openPortal();
            }}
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
              } else if (e.key === 'Enter') {
                recordTerm(value);
                setOpen(false);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
            onBlur={() => {
              setFocused(false);
              setSlotAnimated(false);
              blurGraceUntilRef.current = Date.now() + 1800;
              if (value.trim()) recordTerm(value);
              setTimeout(() => setOpen(false), 130);
            }}
          />
        </div>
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

export function SettlementFilterBar({
  settlements,
  filters,
  selectedServer = null,
  lang = 'ko',
  onChangeFilter,
  onClearFilters
}) {
  const t = useT(lang);
  // Single master round-robin clock: Boss(0) -> Item(1) -> Participant(2) -> Boss(0) ...
  const [turnTokens, setTurnTokens] = useState([0, 0, 0]);
  const turnCursorRef = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      const idx = turnCursorRef.current % 3;
      turnCursorRef.current += 1;
      setTurnTokens((prev) => {
        const next = [...prev];
        next[idx] = prev[idx] + 1;
        return next;
      });
    }, 1100);
    return () => clearInterval(timer);
  }, []);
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
          label={t.bossFilterLabel}
          value={filters.boss}
          onChange={(v) => onChangeFilter('boss', v)}
          getCandidates={getBossCandidates}
          storageKey="boss_time_settle_search_boss_v1"
          popularTerms={['자켄', '드래곤 비스트', '오르펜', '여왕개미', '카브리오']}
          seqTurnToken={turnTokens[0]}
        />
        <FilterAutocompleteInput
          label={t.itemName}
          value={filters.item}
          onChange={(v) => onChangeFilter('item', v)}
          getCandidates={getItemCandidates}
          storageKey="boss_time_settle_search_item_v1"
          popularTerms={['아스타로트', '발라카스 커터', '자켄의 망토', '여왕개미의 날개']}
          seqTurnToken={turnTokens[1]}
        />
        <FilterAutocompleteInput
          label={t.participant}
          value={filters.participant}
          onChange={(v) => onChangeFilter('participant', v)}
          getCandidates={getParticipantCandidates}
          storageKey="boss_time_settle_search_part_v1"
          popularTerms={['김전사', '박궁수', '이법사', '최힐러', '한기사']}
          seqTurnToken={turnTokens[2]}
        />
        <button className="btn" type="button" onClick={onClearFilters}>
          {t.reset}
        </button>
        {selectedServer?.world && (
          <span
            className="settle-server-pill tabular"
            title={`${selectedServer.world} ${selectedServer.num} ${t.selectedServerPrice}`}
          >
            {selectedServer.world} {selectedServer.num}
          </span>
        )}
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
const GOLD_SLOT_DURATION_MS = SLOT_DURATION_MS * 2;
const CARD_ESTIMATED_HEIGHT = 76;
const DICE_HISTORY_KEY = 'boss_time_dice_history_v1';
const DICE_HISTORY_LIMIT = 100;

// Exact 1.00 / n uniform random draw quantized to 0.01 steps (rejection sampling avoids remainder bias)
function pickUniformHundredthWinner(candidates) {
  const n = candidates.length;
  if (n <= 1) return candidates[0] || '';

  const stepHundredths = Math.floor(100 / n);
  if (stepHundredths <= 0) {
    return candidates[Math.floor(Math.random() * n)];
  }
  const limit = stepHundredths * n; // e.g., n=3 -> 99 (0.00..0.32, 0.33..0.65, 0.66..0.98)

  const randByte0to99 = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] % 100;
    }
    return Math.floor(Math.random() * 100);
  };

  let roll = randByte0to99();
  let guard = 0;
  while (roll >= limit && guard < 128) {
    roll = randByte0to99();
    guard += 1;
  }
  const idx = Math.min(n - 1, Math.floor(roll / stepHundredths));
  return candidates[idx];
}

function loadDiceHistory() {
  try {
    const raw = localStorage.getItem(DICE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x) => typeof x === 'string' && x.trim()).slice(0, DICE_HISTORY_LIMIT)
      : [];
  } catch (_) {
    return [];
  }
}

// Weighted random draw: within the latest 100 random draws, candidates with fewer wins
// receive +1% higher probability per rank step so non-winners / lower-win users are favored.
function pickFairWeightedWinner(candidates, recentWins) {
  const n = candidates.length;
  if (n <= 1) return candidates[0] || '';

  const latest100 = (recentWins || []).slice(0, DICE_HISTORY_LIMIT);
  const winCounts = new Map();
  candidates.forEach((name) => winCounts.set(name, 0));
  latest100.forEach((w) => {
    if (winCounts.has(w)) winCounts.set(w, winCounts.get(w) + 1);
  });

  const distinctDesc = [...new Set(candidates.map((c) => winCounts.get(c)))].sort((a, b) => b - a);
  const tierByCount = new Map(distinctDesc.map((cnt, idx) => [cnt, idx]));
  const bonuses = candidates.map((c) => tierByCount.get(winCounts.get(c)) || 0);
  const avgBonus = bonuses.reduce((acc, v) => acc + v, 0) / n;
  const basePct = 100 / n;
  const weights = bonuses.map((b) => Math.max(0.5, basePct + (b - avgBonus)));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let r = Math.random() * totalWeight;
  for (let i = 0; i < n; i += 1) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[n - 1];
}

function SettleSkeletonCard({ isMini = false }) {
  return (
    <div className="settle-card settle-skeleton-card" aria-hidden="true">
      <div className={`settle-row${isMini ? ' is-mini' : ''}`}>
        {!isMini && (
          <div className="settle-time">
            <span className="skel-bar" style={{ width: '68px', height: '13px' }} />
            <span className="skel-bar" style={{ width: '54px', height: '11px' }} />
          </div>
        )}
        {!isMini && (
          <div className="settle-boss-col">
            <span className="skel-bar" style={{ width: '108px', height: '15px' }} />
            <div style={{ display: 'flex', gap: '4px' }}>
              <span className="skel-bar" style={{ width: '34px', height: '20px' }} />
              <span className="skel-bar" style={{ width: '34px', height: '20px' }} />
              <span className="skel-bar" style={{ width: '44px', height: '20px' }} />
            </div>
          </div>
        )}
        <div className="item-thumb-settle">
          <span className="skel-bar" style={{ width: '52px', height: '52px', borderRadius: '7px' }} />
        </div>
        <div className="settle-main-col">
          <div className="settle-top-line">
            <div className="settle-top-left">
              {isMini && <span className="skel-bar" style={{ width: '82px', height: '15px' }} />}
              <span className="skel-bar" style={{ width: '124px', height: '16px' }} />
              <span className="skel-bar" style={{ width: '96px', height: '24px' }} />
              <span className="skel-bar" style={{ width: '26px', height: '24px' }} />
            </div>
            <span className="skel-bar" style={{ width: '72px', height: '26px' }} />
          </div>
          <span className="skel-bar" style={{ width: '100%', height: '26px' }} />
        </div>
      </div>
    </div>
  );
}

function buildSlotReel(candidates, winner, prevWinner, isGoldTie = false) {
  const reelLen = candidates.length === 1 ? 8 : isGoldTie ? 34 : 18;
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
  dissolvingIds,
  expandedBidIds,
  currentUser,
  recentCutBosses = [],
  selectedServer = null,
  lang = 'ko',
  nowMs = Date.now(),
  viewMode = 'max',
  paneRef,
  onAddEmptySettlement,
  onUpdateBossName,
  onUpdateItemName,
  onOpenEditModal,
  onOpenBidModal,
  onToggleBidDrawer,
  onFinalizeBid,
  onUpdateMemo,
  onUpdateAmount,
  onSetWinner,
  onToggleSettled,
  onChangeBossStage
}) {
  const isMini = viewMode === 'min';
  const [slotMap, setSlotMap] = useState({});
  const [miniBossTip, setMiniBossTip] = useState(null); // { bossName, grade, prob, stageLabel, left, top } | null
  const [diceHistory, setDiceHistory] = useState(() => loadDiceHistory());
  const diceHistoryRef = useRef(diceHistory);
  diceHistoryRef.current = diceHistory;
  const [pageSize, setPageSize] = useState(8);
  const [loadedCount, setLoadedCount] = useState(16);
  const [loadingMore, setLoadingMore] = useState(false);

  // Top + kebab button 1-second hold + halo + card absorption states
  const [addHoldProgress, setAddHoldProgress] = useState(0);
  const [isAddHolding, setIsAddHolding] = useState(false);
  const [isAddAbsorbing, setIsAddAbsorbing] = useState(false);
  const [justAbsorbedId, setJustAbsorbedId] = useState(null);

  const slotTimersRef = useRef({});
  const slotRafsRef = useRef({});
  const loadTimerRef = useRef(null);
  const sentinelRef = useRef(null);
  const addHoldRafRef = useRef(null);
  const addHoldStartRef = useRef(0);
  const addAbsorbTimerRef = useRef(null);
  const cardAbsorbTimerRef = useRef(null);

  // Measure visible viewport height -> preload exactly 1 visible screen + 1 next screen
  useEffect(() => {
    const computePageSize = () => {
      const h = paneRef?.current?.clientHeight || window.innerHeight - 160;
      const perScreen = Math.max(4, Math.ceil(h / CARD_ESTIMATED_HEIGHT));
      setPageSize(perScreen);
      setLoadedCount((prev) => Math.max(prev, perScreen * 2));
    };
    computePageSize();
    window.addEventListener('resize', computePageSize);
    return () => window.removeEventListener('resize', computePageSize);
  }, [paneRef]);

  // Reset initial viewport window when filter result list shrinks/changes dramatically
  const filterSignature = `${filteredSettlements.length}_${filteredSettlements[filteredSettlements.length - 1]?.id || ''}`;
  useEffect(() => {
    setLoadedCount(pageSize * 2);
    setLoadingMore(false);
    if (loadTimerRef.current) {
      clearTimeout(loadTimerRef.current);
      loadTimerRef.current = null;
    }
  }, [filterSignature, pageSize]);

  // Infinite scroll observer (preloads next page 1 full screen ahead + shows skeleton while loading)
  const hasMore = loadedCount < filteredSettlements.length;
  useEffect(() => {
    if (!hasMore || !sentinelRef.current) return undefined;
    const rootEl = paneRef?.current || null;
    const aheadPx = Math.max(240, pageSize * CARD_ESTIMATED_HEIGHT);

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (loadTimerRef.current) return;
        setLoadingMore(true);
        loadTimerRef.current = setTimeout(() => {
          loadTimerRef.current = null;
          setLoadedCount((prev) => Math.min(filteredSettlements.length, prev + pageSize));
          setLoadingMore(false);
        }, 160);
      },
      {
        root: rootEl,
        rootMargin: `0px 0px ${aheadPx}px 0px`,
        threshold: 0
      }
    );

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, pageSize, filteredSettlements.length, paneRef, loadedCount]);

  useEffect(() => {
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current);
    };
  }, []);

  const getBossNameCandidates = useCallback(
    (q) =>
      recentCutBosses
        .filter((b) => !q || b.name.toLowerCase().includes(q))
        .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
        .slice(0, 24)
        .map((b) => ({
          label: b.name,
          color: (GRADE_META[b.grade] || GRADE_META.heroic).color
        })),
    [recentCutBosses]
  );

  const getItemNameCandidates = useCallback((q) => {
    if (!q) return [];
    return searchItems(q, 24).map((it) => {
      const urls = getItemIconUrls(it);
      return {
        label: it.n,
        color: (GRADE_META[it.g] || GRADE_META.common).color,
        iconUrl: urls.primary,
        fallbackIconUrl: urls.fallback
      };
    });
  }, []);

  const cancelAddHold = useCallback(() => {
    if (addHoldRafRef.current) {
      cancelAnimationFrame(addHoldRafRef.current);
      addHoldRafRef.current = null;
    }
    setIsAddHolding(false);
    setAddHoldProgress(0);
  }, []);

  const startAddHold = useCallback(() => {
    if (isAddAbsorbing || addHoldRafRef.current) return;
    setIsAddHolding(true);
    setAddHoldProgress(0);
    addHoldStartRef.current = performance.now();

    const step = (now) => {
      const elapsed = now - addHoldStartRef.current;
      const pct = Math.min(1, elapsed / 500);
      setAddHoldProgress(pct);
      if (pct >= 1) {
        addHoldRafRef.current = null;
        setIsAddHolding(false);
        setIsAddAbsorbing(true);

        const newId = onAddEmptySettlement?.();
        if (newId) {
          setJustAbsorbedId(newId);
          if (cardAbsorbTimerRef.current) clearTimeout(cardAbsorbTimerRef.current);
          cardAbsorbTimerRef.current = setTimeout(() => {
            setJustAbsorbedId(null);
          }, 680);
        }

        if (addAbsorbTimerRef.current) clearTimeout(addAbsorbTimerRef.current);
        addAbsorbTimerRef.current = setTimeout(() => {
          setIsAddAbsorbing(false);
          setAddHoldProgress(0);
        }, 380);
        return;
      }
      addHoldRafRef.current = requestAnimationFrame(step);
    };

    addHoldRafRef.current = requestAnimationFrame(step);
  }, [isAddAbsorbing, onAddEmptySettlement]);

  useEffect(() => {
    return () => {
      if (addHoldRafRef.current) cancelAnimationFrame(addHoldRafRef.current);
      if (addAbsorbTimerRef.current) clearTimeout(addAbsorbTimerRef.current);
      if (cardAbsorbTimerRef.current) clearTimeout(cardAbsorbTimerRef.current);
    };
  }, []);

  const visibleItems = useMemo(
    () => filteredSettlements.slice(0, loadedCount),
    [filteredSettlements, loadedCount]
  );
  const skeletonCount = hasMore ? Math.min(3, filteredSettlements.length - loadedCount) : 0;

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

  const handleDiceRoll = (item, bidTopBidders = [], isGoldReady = false) => {
    if (item.settled || item.diceRolled || item.bidLocked) return;
    if (slotMap[item.id]?.spinning) return;

    const bids = Array.isArray(item.bids) ? item.bids : [];
    const isGoldBidRoll = bids.length > 0;
    if (isGoldBidRoll && !isGoldReady) return;

    const candidates = isGoldBidRoll ? bidTopBidders : extractParticipantsFromMemo(item.memo);
    if (candidates.length === 0) {
      onSetWinner(item.id, '후보 없음', false);
      return;
    }

    const finalWinner = isGoldBidRoll
      ? pickUniformHundredthWinner(candidates)
      : pickFairWeightedWinner(candidates, diceHistoryRef.current);
    const reel = buildSlotReel(candidates, finalWinner, item.winner, isGoldBidRoll);
    const rollKey = Date.now();
    const spinMs = isGoldBidRoll ? GOLD_SLOT_DURATION_MS : SLOT_DURATION_MS;

    clearSlotFor(item.id);

    setSlotMap((prev) => ({
      ...prev,
      [item.id]: {
        reel,
        active: false,
        spinning: true,
        landed: false,
        isGold: isGoldBidRoll,
        rollKey
      }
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
      onSetWinner(item.id, finalWinner, isGoldBidRoll);
      setDiceHistory((prev) => {
        const next = [finalWinner, ...prev].slice(0, DICE_HISTORY_LIMIT);
        try {
          localStorage.setItem(DICE_HISTORY_KEY, JSON.stringify(next));
        } catch (_) {}
        return next;
      });

      if (isGoldBidRoll) {
        // Keep golden slot border glowing right after landing
        setSlotMap((prev) =>
          prev[item.id]?.rollKey === rollKey
            ? { ...prev, [item.id]: { ...prev[item.id], spinning: false, landed: true } }
            : prev
        );
        slotTimersRef.current[item.id] = setTimeout(() => {
          delete slotTimersRef.current[item.id];
          setSlotMap((prev) => {
            if (prev[item.id]?.rollKey !== rollKey) return prev;
            const next = { ...prev };
            delete next[item.id];
            return next;
          });
        }, 2400);
      } else {
        delete slotTimersRef.current[item.id];
        setSlotMap((prev) => {
          if (prev[item.id]?.rollKey !== rollKey) return prev;
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }
    }, spinMs + 40);
  };

  return (
    <div className="content-wrap settlement-wrap">
      <div
        className={`settle-top-add-zone${isAddHolding ? ' is-holding' : ''}${isAddAbsorbing ? ' is-absorbing' : ''}`}
        style={{ '--hold-p': addHoldProgress }}
      >
        <span className="settle-top-add-line left" aria-hidden="true" />
        <button
          type="button"
          className="settle-top-add-btn"
          title="0.5초간 누르면 새 정산 카드가 추가됩니다"
          aria-label="정산 아이템 추가 (0.5초간 길게 누르기)"
          onMouseDown={(e) => {
            if (e.button === 0) startAddHold();
          }}
          onMouseUp={cancelAddHold}
          onMouseLeave={cancelAddHold}
          onTouchStart={(e) => {
            e.preventDefault();
            startAddHold();
          }}
          onTouchEnd={cancelAddHold}
          onTouchCancel={cancelAddHold}
          onBlur={cancelAddHold}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
        <span className="settle-top-add-line right" aria-hidden="true" />
      </div>

      <div className="settlement-list" id="settlementList">
        {filteredSettlements.length === 0 ? (
          <div className="empty-state">조건에 해당하는 정산 내역이 없습니다</div>
        ) : (
          <>
            {visibleItems.map((item) => {
              const currentStage = item.bossStage || 'normal';
              const slot = slotMap[item.id];
              const isRolling = Boolean(slot?.spinning);
              const hasBossName = Boolean((item.bossName || '').trim());
              const hasItemName = Boolean((item.itemName || '').trim());
              const isJustAbsorbed = item.id === justAbsorbedId;
              const isDissolving = Boolean(dissolvingIds?.has(item.id));
              const bids = Array.isArray(item.bids) ? item.bids : [];
              const bidCount = bids.length;
              const isBidsOpen = bidCount > 0 && Boolean(expandedBidIds?.has(item.id));
              const maxBidPrice = bidCount > 0 ? Math.max(...bids.map((b) => Number(b.price) || 0)) : 0;
              const topBidderNames =
                maxBidPrice > 0
                  ? [
                      ...new Set(
                        bids
                          .filter((b) => Number(b.price) === maxBidPrice)
                          .map((b) => b.bidderName)
                      )
                    ]
                  : [];
              const isTopTie = topBidderNames.length >= 2;
              const isBidLocked = Boolean(item.bidLocked);
              const isMonarch = currentUser?.role === 'monarch';
              const isDiceLockedOnce = Boolean(item.diceRolled);

              // First bid immediately activates golden dice with a 3-day (72h) countdown
              const firstBidAt =
                bidCount > 0
                  ? item.firstBidAt ||
                    Math.min(...bids.map((b) => Number(b.createdAt) || nowMs))
                  : null;
              const goldRemainMs = firstBidAt
                ? Math.max(0, firstBidAt + GOLD_DICE_WAIT_MS - nowMs)
                : 0;
              const isGoldActivated = Boolean(
                bidCount > 0 && !item.settled && !isBidLocked && !isDiceLockedOnce
              );
              const isGoldClickable = Boolean(isGoldActivated && goldRemainMs <= 0);
              const showGoldCounter = Boolean(isGoldActivated && goldRemainMs > 0);
              const diceDisabled =
                item.settled ||
                isRolling ||
                isDiceLockedOnce ||
                isBidLocked ||
                (bidCount > 0 && !isGoldClickable);
              const activeGoldWinner =
                item.goldWinner && topBidderNames.includes(item.goldWinner)
                  ? item.goldWinner
                  : '';
              const stageMeta = BOSS_STAGES.find((st) => st.value === currentStage);
              return (
                <div
                  key={item.id}
                  data-settle-id={item.id}
                  className={`settle-card-shell${isJustAbsorbed ? ' settle-card-absorbed' : ''}${isDissolving ? ' is-dissolving' : ''}${isBidsOpen ? ' is-bids-open' : ''}`}
                >
                  {!item.settled && (
                    <button
                      type="button"
                      className="settle-gear-tab"
                      title="보스 / 아이템 수정 및 삭제"
                      aria-label="보스 / 아이템 수정 및 삭제"
                      onClick={() => onOpenEditModal?.(item.id)}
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
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                      </svg>
                    </button>
                  )}

                  <div className={`settle-card${item.settled ? ' done' : ''}`}>
                    <div className={`settle-row${isMini ? ' is-mini' : ''}`}>
                      {!isMini && (
                        <div className="settle-time tabular settle-dim">
                          <span className="settle-time-date">{formatDateISO(item.killTime)}</span>
                          <span className="settle-time-hms">{formatHMS(item.killTime)}</span>
                        </div>
                      )}

                      {!isMini && (
                        <div className="settle-boss-col settle-dim">
                          <div className="settle-boss-wrap">
                            <span
                              className={`grade-dot${hasBossName ? '' : ' is-placeholder'}`}
                              data-grade={item.grade || 'heroic'}
                            />
                            {!hasBossName ? (
                              <DoubleClickField
                                className="settle-boss-input"
                                value=""
                                displayText=""
                                placeholder="보스 이름"
                                inputPlaceholder="보스 이름 입력"
                                getCandidates={getBossNameCandidates}
                                onCommit={(val) => {
                                  const trimmed = val.trim();
                                  if (trimmed) onUpdateBossName?.(item.id, trimmed);
                                }}
                              />
                            ) : (
                              <span className="settle-boss">{item.bossName}</span>
                            )}
                            <span
                              className={`spawn-prob tabular${hasBossName ? '' : ' is-placeholder'}`}
                            >
                              {item.prob ?? 100}%
                            </span>
                          </div>
                          <div className="stage-btn-group" role="radiogroup" aria-label="보스 상태">
                            {BOSS_STAGES.map((st) => (
                              <button
                                key={st.value}
                                type="button"
                                disabled={item.settled}
                                className={`stage-btn ${st.cls}${currentStage === st.value ? ' active' : ''}`}
                                onClick={() => !item.settled && onChangeBossStage(item.id, st.value)}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="item-thumb-settle settle-dim">
                        <ItemArt
                          itemName={item.itemName}
                          size={52}
                          selectedServer={selectedServer}
                        />
                      </div>

                      <div className="settle-main-col">
                        <div className="settle-top-line">
                          <div className="settle-top-left settle-dim">
                            {!hasItemName ? (
                              <DoubleClickField
                                className="settle-item-input"
                                value=""
                                displayText=""
                                placeholder="아이템 이름"
                                inputPlaceholder="아이템 이름 검색"
                                getCandidates={getItemNameCandidates}
                                openAcOnFocus={false}
                                onCommit={(val) => {
                                  const trimmed = val.trim();
                                  if (trimmed) onUpdateItemName?.(item.id, trimmed);
                                }}
                              />
                            ) : (
                              <span
                                className={`settle-item-name${isMini && hasBossName ? ' has-mini-boss-tip' : ''}`}
                                onMouseEnter={(e) => {
                                  if (!isMini || !hasBossName) return;
                                  const r = e.currentTarget.getBoundingClientRect();
                                  setMiniBossTip({
                                    bossName: item.bossName,
                                    grade: item.grade || 'heroic',
                                    prob: item.prob ?? 100,
                                    stageLabel: stageMeta?.label || '일반',
                                    stageCls: stageMeta?.cls || 'stage-normal',
                                    left: r.left + r.width / 2,
                                    top: r.top - 8,
                                    visible: true
                                  });
                                }}
                                onMouseLeave={() => {
                                  if (isMini) {
                                    setMiniBossTip((prev) =>
                                      prev ? { ...prev, visible: false } : null
                                    );
                                  }
                                }}
                              >
                                {item.itemName}
                              </span>
                            )}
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
                              className={`bid-btn${bidCount > 0 ? ' has-bids' : ''}`}
                              disabled={item.settled || isBidLocked}
                              title={
                                item.settled
                                  ? '정산 완료된 아이템은 입찰할 수 없습니다'
                                  : isBidLocked
                                    ? '입찰이 확정되어 더 이상 수정할 수 없습니다'
                                    : '아이템 입찰 등록'
                              }
                              onClick={(e) => {
                                const rect = e.currentTarget
                                  .closest('.settle-card')
                                  ?.getBoundingClientRect();
                                onOpenBidModal?.(item.id, null, rect || null);
                              }}
                            >
                              <span>입찰</span>
                              {bidCount > 0 && <span className="bid-count tabular">{bidCount}</span>}
                            </button>
                            <button
                              type="button"
                              className={`dice-btn${isRolling ? ' rolling' : ''}${isGoldClickable ? ' golden-tie' : isGoldActivated ? ' golden-waiting' : ''}`}
                              disabled={diceDisabled}
                              title={
                                item.settled
                                  ? '정산 완료된 아이템은 주사위를 돌릴 수 없습니다'
                                  : isBidLocked
                                    ? '입찰이 확정되어 주사위를 돌릴 수 없습니다'
                                    : isDiceLockedOnce
                                      ? '주사위는 1회만 돌릴 수 있습니다'
                                      : isGoldClickable
                                        ? `황금 주사위 추첨 가능 (${topBidderNames.join(', ')})`
                                        : isGoldActivated
                                          ? `황금 주사위 대기 중 · ${formatGoldCountdown(goldRemainMs)} 후 클릭 가능`
                                          : '참여자 랜덤 추첨'
                              }
                              aria-label="참여자 랜덤 추첨"
                              onClick={() =>
                                handleDiceRoll(
                                  item,
                                  bidCount > 0 ? topBidderNames : [],
                                  isGoldClickable
                                )
                              }
                            >
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 16 16"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <rect x="2" y="2" width="12" height="12" rx="2.4" />
                                <circle cx="5.25" cy="5.25" r="0.95" fill="currentColor" stroke="none" />
                                <circle cx="10.75" cy="5.25" r="0.95" fill="currentColor" stroke="none" />
                                <circle cx="8" cy="8" r="0.95" fill="currentColor" stroke="none" />
                                <circle cx="5.25" cy="10.75" r="0.95" fill="currentColor" stroke="none" />
                                <circle cx="10.75" cy="10.75" r="0.95" fill="currentColor" stroke="none" />
                              </svg>
                            </button>
                            {showGoldCounter && !slot && (
                              <span
                                className="gold-countdown-pill tabular"
                                title="최초 입찰 후 3일 경과 시 황금 주사위 활성화"
                              >
                                {formatGoldCountdown(goldRemainMs)}
                              </span>
                            )}
                            {slot ? (
                              <div
                                className={`dice-slot-window${slot.isGold ? ' is-gold' : ''}${slot.landed ? ' is-landed' : ''}`}
                                key={slot.rollKey}
                              >
                                <div className="dice-slot-viewport">
                                  <div
                                    className={`dice-slot-reel${slot.active ? ' spun' : ''}${slot.isGold ? ' is-gold-reel' : ''}`}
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
                                  className={`dice-winner-badge${item.winner === '후보 없음' ? ' empty' : ''}${activeGoldWinner && item.winner === activeGoldWinner ? ' is-gold-win' : ''}`}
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
                          multilineMaxLines={3}
                          onCommit={(val) => onUpdateMemo(item.id, val.trim())}
                        />
                      </div>
                    </div>

                    {bidCount > 0 && (
                      <div className={`settle-bid-drawer-wrap${isBidsOpen ? ' open' : ''}`}>
                        <div className="settle-bid-drawer-inner">
                          <div className={`settle-bid-grid${isMini ? ' is-mini' : ''}`}>
                            <div className="settle-bid-list">
                              {bids.map((b) => {
                                const isOwner = Boolean(
                                  currentUser?.id && b.ownerId === currentUser.id
                                );
                                const isTopBid =
                                  maxBidPrice > 0 && Number(b.price) === maxBidPrice;
                                const isGoldWinnerRow = Boolean(
                                  isTopBid && activeGoldWinner && b.bidderName === activeGoldWinner
                                );
                                const showLeadingBadge = Boolean(
                                  isTopBid && !activeGoldWinner && !isBidLocked
                                );
                                const canMonarchFinalize = Boolean(
                                  showLeadingBadge &&
                                    isMonarch &&
                                    !item.settled &&
                                    !isTopTie &&
                                    goldRemainMs <= 0
                                );
                                return (
                                  <div
                                    key={b.id}
                                    className={`settle-bid-row${isGoldWinnerRow ? ' is-gold-winner' : isTopBid ? ' is-top' : ''}`}
                                  >
                                    <span className="settle-bid-user">
                                      <span className="settle-bid-name">{b.bidderName}</span>
                                      {isGoldWinnerRow ? (
                                        <span className="settle-bid-badge is-won">입찰</span>
                                      ) : canMonarchFinalize ? (
                                        <button
                                          type="button"
                                          className="settle-bid-badge is-leading monarch-finalize-btn"
                                          title="군주 권한: 클릭 시 최종 입찰 확정 (확정 후 수정 불가)"
                                          onClick={() => onFinalizeBid?.(item.id, b.bidderName)}
                                        >
                                          <span className="lbl-default">유력</span>
                                          <span className="lbl-hover">입찰</span>
                                        </button>
                                      ) : showLeadingBadge ? (
                                        <span className="settle-bid-badge is-leading">유력</span>
                                      ) : null}
                                      {isOwner && <span className="settle-bid-me">본인</span>}
                                    </span>
                                    <span className="settle-bid-price tabular">
                                      <DiamondIcon />
                                      <span>{formatNumber(b.price)}</span>
                                    </span>
                                    <span className="settle-bid-time tabular">
                                      {formatBidTimestamp(b.createdAt)}
                                    </span>
                                    <span className="settle-bid-action">
                                      {isOwner && !item.settled && !isBidLocked ? (
                                        <button
                                          type="button"
                                          className="settle-bid-edit-btn"
                                          onClick={(e) => {
                                            const rect = e.currentTarget
                                              .closest('.settle-card')
                                              ?.getBoundingClientRect();
                                            onOpenBidModal?.(item.id, b.id, rect || null);
                                          }}
                                        >
                                          수정
                                        </button>
                                      ) : null}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {bidCount > 0 && (
                    <button
                      type="button"
                      className={`settle-bid-expand-btn${isBidsOpen ? ' open' : ''}`}
                      title={isBidsOpen ? '입찰 목록 접기' : `입찰 목록 펼치기 (${bidCount}명)`}
                      aria-label={isBidsOpen ? '입찰 목록 접기' : '입찰 목록 펼치기'}
                      onClick={() => onToggleBidDrawer?.(item.id)}
                    >
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                  )}
                </div>
              );
            })}

            {hasMore && (
              <div ref={sentinelRef} className="settle-sentinel">
                {Array.from({ length: loadingMore ? skeletonCount : Math.min(2, skeletonCount) }).map(
                  (_, idx) => (
                    <SettleSkeletonCard key={`skel_${idx}`} isMini={isMini} />
                  )
                )}
              </div>
            )}
          </>
        )}
      </div>

      {createPortal(
        <div
          className={`mini-boss-tooltip${miniBossTip?.visible ? ' open' : ''}`}
          style={
            miniBossTip
              ? { left: `${miniBossTip.left}px`, top: `${miniBossTip.top}px` }
              : { left: '-9999px', top: '-9999px' }
          }
          role="tooltip"
          aria-hidden={!miniBossTip?.visible}
        >
          {miniBossTip && (
            <>
              <span className="grade-dot" data-grade={miniBossTip.grade} />
              <span className="mini-boss-tip-name">{miniBossTip.bossName}</span>
              <span className="mini-boss-tip-prob tabular">{miniBossTip.prob}%</span>
              <span className={`mini-boss-tip-stage ${miniBossTip.stageCls}`}>
                {miniBossTip.stageLabel}
              </span>
            </>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
