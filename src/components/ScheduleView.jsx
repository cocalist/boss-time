import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GRADE_META, getItemIconUrls, getWorldGroupId, searchItems } from '../data/catalog';
import { useT } from '../i18n/translations';
import {
  MIN,
  formatHMS,
  formatNumber,
  formatRemain,
  normalizeHHMM,
  parseDirectTimeToMs
} from '../utils/time';
import AutocompletePortal from './AutocompletePortal';
import DoubleClickField from './DoubleClickField';
import HoldWaterButton from './HoldWaterButton';
import ItemArt from './ItemArt';
import { ServerEmblemIcon } from './ServerSelectModal';
import SlashFxPortal from './SlashFxPortal';

function getRegisteredItemCount(boss) {
  return boss.items.filter((it) => (it.name && it.name.trim()) || Number(it.price) > 0).length;
}

function BossCard({
  boss,
  staggerIndex = 0,
  nowMs,
  lang = 'ko',
  selectedServer = null,
  isJustAbsorbed = false,
  isDissolving = false,
  isFilterMatch = false,
  isFilterDim = false,
  onToggleExpand,
  onToggleMute,
  onToggleHide,
  onUpdateRegion,
  onCut,
  onMiss,
  onDirectTime,
  onOpenGear,
  onUpdateItem,
  onAddDraftItem,
  onDeleteItem,
  onInteraction
}) {
  const t = useT(lang);
  const [directVal, setDirectVal] = useState('');
  const [slashFx, setSlashFx] = useState(null);
  const [zzzAnim, setZzzAnim] = useState(0);
  const [actionDimmed, setActionDimmed] = useState(false);
  const [draft, setDraft] = useState({ name: '', price: '', memo: '' });
  const nameWrapRef = useRef(null);
  const dimTimerRef = useRef(null);
  const pendingDimModeRef = useRef(null);

  const diff = boss.nextSpawnAt - nowMs;
  let pillClass = 'remain-pill tabular';
  if (diff <= 0) pillClass += ' overdue';
  else if (diff <= 1 * MIN) pillClass += ' soon-1m';
  else if (diff <= 5 * MIN) pillClass += ' soon-5m';

  const regCount = getRegisteredItemCount(boss);

  const getItemCandidates = useCallback((q) => {
    if (!q) return [];
    return searchItems(q, 20).map((it) => {
      const urls = getItemIconUrls(it);
      return {
        label: it.n,
        color: (GRADE_META[it.g] || GRADE_META.common).color,
        iconUrl: urls.primary,
        fallbackIconUrl: urls.fallback
      };
    });
  }, []);

  const clearDimTimer = useCallback(() => {
    if (dimTimerRef.current) {
      clearTimeout(dimTimerRef.current);
      dimTimerRef.current = null;
    }
  }, []);

  const scheduleActionDim = useCallback(
    (delayMs) => {
      clearDimTimer();
      dimTimerRef.current = setTimeout(() => {
        dimTimerRef.current = null;
        pendingDimModeRef.current = null;
        setActionDimmed(true);
      }, delayMs);
    },
    [clearDimTimer]
  );

  useEffect(() => {
    if (!boss.actionLocked) {
      clearDimTimer();
      pendingDimModeRef.current = null;
      setActionDimmed(false);
      return;
    }
    if (!actionDimmed && !dimTimerRef.current && pendingDimModeRef.current !== 'cut') {
      scheduleActionDim(pendingDimModeRef.current === 'miss' ? 2450 : 850);
    }
  }, [boss.actionLocked, actionDimmed, clearDimTimer, scheduleActionDim]);

  useEffect(() => {
    return () => clearDimTimer();
  }, [clearDimTimer]);

  const handleCutClick = () => {
    if (boss.actionLocked) return;
    pendingDimModeRef.current = 'cut';
    clearDimTimer();
    onCut(boss.id);
    if (nameWrapRef.current) {
      const rect = nameWrapRef.current.getBoundingClientRect();
      setSlashFx({
        id: Date.now(),
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2
      });
      // Safety fallback in case slash completion callback is skipped
      scheduleActionDim(920);
    } else {
      scheduleActionDim(760);
    }
  };

  const handleSlashDone = useCallback(
    (doneId) => {
      setSlashFx((cur) => (cur && cur.id === doneId ? null : cur));
      if (pendingDimModeRef.current === 'cut') {
        clearDimTimer();
        pendingDimModeRef.current = null;
        setActionDimmed(true);
      }
    },
    [clearDimTimer]
  );

  const handleMissClick = () => {
    if (boss.actionLocked) return;
    pendingDimModeRef.current = 'miss';
    onMiss(boss.id);
    const id = Date.now();
    setZzzAnim(id);
    scheduleActionDim(2450);
    setTimeout(() => setZzzAnim((cur) => (cur === id ? 0 : cur)), 2950);
  };

  useEffect(() => {
    if (!boss.autoMissedAt) return undefined;
    const id = boss.autoMissedAt;
    pendingDimModeRef.current = 'miss';
    setZzzAnim(id);
    scheduleActionDim(2450);
    const t = setTimeout(() => setZzzAnim((cur) => (cur === id ? 0 : cur)), 2950);
    return () => clearTimeout(t);
  }, [boss.autoMissedAt, scheduleActionDim]);

  const commitDirect = (asCut = false) => {
    if (!directVal.trim()) return;
    const ms = parseDirectTimeToMs(directVal);
    if (ms !== null) {
      if (asCut) {
        pendingDimModeRef.current = 'cut';
        clearDimTimer();
        onDirectTime(boss.id, ms, true);
        if (nameWrapRef.current) {
          const rect = nameWrapRef.current.getBoundingClientRect();
          setSlashFx({
            id: Date.now(),
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
          });
          scheduleActionDim(920);
        } else {
          scheduleActionDim(760);
        }
      } else {
        onDirectTime(boss.id, ms, false);
      }
      setDirectVal('');
    }
  };

  const promoteDraft = (nextDraft) => {
    if (nextDraft.name || Number(nextDraft.price) > 0 || nextDraft.memo) {
      onAddDraftItem(boss.id, nextDraft);
      setDraft({ name: '', price: '', memo: '' });
    } else {
      setDraft(nextDraft);
    }
  };

  const bossCategory = boss.category || (boss.isWorldBoss ? 'world' : 'mainland');

  return (
    <div
      className={`boss-card-shell boss-card-stagger${isDissolving ? ' is-dissolving' : ''}${boss.muted ? ' is-muted-boss' : ''}${boss.hidden ? ' is-hidden-boss' : ''}`}
      style={{ '--stagger-idx': staggerIndex }}
      data-boss-id={boss.id}
    >
      {/* Item #3: Right-side 3-icon sliding action tray: Bell (Mute) -> Eye (Hide) -> Gear (Settings) */}
      <div
        className={`boss-right-tabs${boss.isWorldBoss ? ' is-world-boss' : ''}`}
        data-category={bossCategory}
      >
        <button
          className={`boss-side-icon-btn boss-bell-btn${boss.muted ? ' muted' : ' active'}`}
          type="button"
          title={boss.muted ? '알림 무음 상태 (클릭하여 알림 켜기)' : '알림 받는 보스 (클릭하여 무음 전환)'}
          aria-label={boss.muted ? '보스 알림 켜기' : '보스 알림 끄기'}
          aria-pressed={!boss.muted}
          onClick={() => {
            onInteraction();
            onToggleMute?.(boss.id);
          }}
        >
          {boss.muted ? (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              <path d="M18.63 13A17.89 17.89 0 0 1 18 8" />
              <path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14" />
              <path d="M18 8a6 6 0 0 0-9.33-5" />
              <line x1="2" y1="2" x2="22" y2="22" />
            </svg>
          ) : (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          )}
        </button>

        <button
          className={`boss-side-icon-btn boss-eye-btn${boss.hidden ? ' is-hidden' : ''}`}
          type="button"
          title={
            boss.hidden
              ? '숨김 해제 (클릭하여 다시 노출 및 알림 허용)'
              : '카드 숨기기 (스케줄에서 숨기고 알림 끄기)'
          }
          aria-label={boss.hidden ? '보스 카드 숨김 해제' : '보스 카드 숨기기'}
          aria-pressed={Boolean(boss.hidden)}
          onClick={() => {
            onInteraction();
            onToggleHide?.(boss.id);
          }}
        >
          {boss.hidden ? (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
              <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
          ) : (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>

        <button
          className="boss-side-icon-btn boss-gear-btn"
          type="button"
          title="보스 설정"
          aria-label="보스 설정"
          onClick={() => {
            onInteraction();
            onOpenGear(boss.id);
          }}
        >
          <svg
            width="13"
            height="13"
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
      </div>

      <div
        className={`boss-card${boss.expanded ? ' expanded' : ''}${boss.isWorldBoss ? ' is-world-boss' : ''}${actionDimmed ? ' action-dimmed' : ''}${isJustAbsorbed ? ' boss-card-absorbed' : ''}${isFilterMatch ? ' is-filter-match' : ''}${isFilterDim ? ' is-filter-dim' : ''}`}
        data-category={bossCategory}
      >
      <div className="boss-row">
        <div
          className="row-toggle-zone"
          onClick={(e) => {
            if (e.target.closest('.region-box')) return;
            onToggleExpand(boss.id);
          }}
        >
          <DoubleClickField
            className="region-box"
            value={boss.region}
            displayText={boss.region}
            placeholder="지역 입력"
            inputPlaceholder="사냥터 위치"
            stopDblClickPropagation
            onInteraction={onInteraction}
            onSingleClick={() => onToggleExpand(boss.id)}
            onCommit={(val) => onUpdateRegion(boss.id, val.trim())}
          />

          <div className="boss-identity">
            <span
              className={`grade-dot${boss.isGradeUnset || !boss.grade ? ' is-placeholder' : ''}`}
              data-grade={boss.grade || 'heroic'}
            />
            <span ref={nameWrapRef} className={`boss-name-wrap${slashFx ? ' slashed' : ''}`}>
              <span className="boss-name">{boss.name}</span>
              {zzzAnim !== 0 && (
                <span className="zzz-layer" key={`zzz-${zzzAnim}`}>
                  <span className="zzz-char z1">z</span>
                  <span className="zzz-char z2">z</span>
                  <span className="zzz-char z3">Z</span>
                </span>
              )}
            </span>
            <SlashFxPortal fx={slashFx} onDone={handleSlashDone} />
            <span className="spawn-prob tabular">{boss.prob}%</span>
            {bossCategory === 'event' && boss.eventEndDate && (
              <span className="event-date-tag tabular" title={`${boss.eventStartDate || ''} ~ ${boss.eventEndDate}`}>
                ~{boss.eventEndDate.slice(5)}
              </span>
            )}
            {regCount > 0 && <span className="item-count-badge tabular">{regCount}</span>}
          </div>

          <div className="time-block">
            <span className="next-time tabular">{formatHMS(boss.nextSpawnAt)}</span>
            <span className={pillClass}>{formatRemain(diff)}</span>
          </div>
        </div>

        <div className="action-group">
          <button
            className={`btn btn-cut${boss.actionLocked && boss.lastAction === 'cut' ? ' is-selected-action' : ''}`}
            type="button"
            disabled={boss.actionLocked}
            onClick={handleCutClick}
          >
            <span>{t.cut}</span>
          </button>
          <button
            className={`btn btn-miss${boss.actionLocked && boss.lastAction === 'miss' ? ' is-selected-action' : ''}`}
            type="button"
            disabled={boss.actionLocked}
            onClick={handleMissClick}
          >
            <span>{t.miss}</span>
            {boss.missCount > 0 && <span className="miss-count tabular">{boss.missCount}</span>}
          </button>
        </div>

        <div className="direct-time-wrap">
          <input
            className="direct-time-input tabular"
            type="text"
            maxLength={8}
            placeholder={t.directTimePlaceholder}
            value={directVal}
            onChange={(e) => {
              onInteraction();
              setDirectVal(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitDirect(true);
                e.currentTarget.blur();
              }
            }}
            onBlur={() => commitDirect(false)}
          />
        </div>
      </div>

      <div className="card-drawer-wrap">
        <div className="card-drawer-inner">
          <div className="card-drawer">
            {boss.items.map((it) => (
              <div className="drawer-item-row" key={it.id}>
                <div className="item-thumb-sm">
                  <ItemArt itemName={it.name} size={54} selectedServer={selectedServer} />
                </div>

                <div className="drawer-field">
                  <span className="field-label">아이템 이름 검색</span>
                  <DoubleClickField
                    className="drawer-dbl"
                    value={it.name}
                    displayText={it.name}
                    placeholder="아이템 이름"
                    inputPlaceholder="아이템 검색"
                    getCandidates={getItemCandidates}
                    openAcOnFocus={false}
                    onInteraction={onInteraction}
                    onCommit={(val) => onUpdateItem(boss.id, it.id, { name: val.trim() })}
                  />
                </div>

                <div className="drawer-field">
                  <span className="field-label">판매 등록 다이아</span>
                  <DoubleClickField
                    className="drawer-dbl"
                    tabular
                    numericOnly
                    value={it.price ? String(it.price) : ''}
                    displayText={it.price ? `${formatNumber(it.price)} 다이아` : ''}
                    placeholder="0 다이아"
                    inputPlaceholder="숫자 입력"
                    onInteraction={onInteraction}
                    onCommit={(val) => {
                      const n = Number(String(val).replace(/[^\d]/g, ''));
                      onUpdateItem(boss.id, it.id, { price: n > 0 ? n : '' });
                    }}
                  />
                </div>

                <div className="drawer-field">
                  <span className="field-label">참여자 및 메모</span>
                  <DoubleClickField
                    className="drawer-dbl"
                    value={it.memo}
                    displayText={it.memo}
                    placeholder="참여자 / 메모"
                    inputPlaceholder="참여자 및 메모"
                    onInteraction={onInteraction}
                    onCommit={(val) => onUpdateItem(boss.id, it.id, { memo: val.trim() })}
                  />
                </div>

                <button
                  className="btn btn-item-del"
                  type="button"
                  onClick={() => onDeleteItem(boss.id, it.id)}
                >
                  삭제
                </button>
              </div>
            ))}

            {/* Blank row to add another drop item */}
            <div className="drawer-item-row">
              <div className="item-thumb-sm">
                <ItemArt itemName={draft.name} size={54} selectedServer={selectedServer} />
              </div>

              <div className="drawer-field">
                <span className="field-label">아이템 이름 검색</span>
                <DoubleClickField
                  className="drawer-dbl"
                  value={draft.name}
                  displayText={draft.name}
                  placeholder="아이템 이름"
                  inputPlaceholder="아이템 검색"
                  getCandidates={getItemCandidates}
                  openAcOnFocus={false}
                  onInteraction={onInteraction}
                  onCommit={(val) => {
                    const next = { ...draft, name: val.trim() };
                    promoteDraft(next);
                  }}
                />
              </div>

              <div className="drawer-field">
                <span className="field-label">판매 등록 다이아</span>
                <DoubleClickField
                  className="drawer-dbl"
                  tabular
                  numericOnly
                  value={draft.price ? String(draft.price) : ''}
                  displayText={draft.price ? `${formatNumber(draft.price)} 다이아` : ''}
                  placeholder="0 다이아"
                  inputPlaceholder="숫자 입력"
                  onInteraction={onInteraction}
                  onCommit={(val) => {
                    const n = Number(String(val).replace(/[^\d]/g, ''));
                    const next = { ...draft, price: n > 0 ? n : '' };
                    promoteDraft(next);
                  }}
                />
              </div>

              <div className="drawer-field">
                <span className="field-label">참여자 및 메모</span>
                <DoubleClickField
                  className="drawer-dbl"
                  value={draft.memo}
                  displayText={draft.memo}
                  placeholder="참여자 / 메모"
                  inputPlaceholder="참여자 및 메모"
                  onInteraction={onInteraction}
                  onCommit={(val) => {
                    const next = { ...draft, memo: val.trim() };
                    promoteDraft(next);
                  }}
                />
              </div>

              <button
                className="btn btn-item-act"
                type="button"
                onClick={() => promoteDraft(draft)}
              >
                추가
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}

const SCHED_SEARCH_HISTORY_KEY = 'boss_time_sched_searches_v1';
const POPULAR_SEARCH_TERMS = ['오르펜', '여왕개미', '드래곤 비스트', '기란', '오렌', '아덴', '자켄'];

function loadRecentSearches() {
  try {
    const raw = localStorage.getItem(SCHED_SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((s) => typeof s === 'string' && s.trim()) : [];
  } catch (_) {
    return [];
  }
}

function ScheduleBossFilter({ bosses = [], recentCutBosses = [], value, onChange, lang = 'ko' }) {
  const t = useT(lang);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [idx, setIdx] = useState(0);
  const [anchorRect, setAnchorRect] = useState(null);
  const [boxWidth, setBoxWidth] = useState(154);
  const [recentSearches, setRecentSearches] = useState(() => loadRecentSearches());
  const [slotIdx, setSlotIdx] = useState(0);
  const [slotAnimated, setSlotAnimated] = useState(false);
  const wrapRef = useRef(null);
  const mirrorRef = useRef(null);

  const basePlaceholder = lang === 'en' ? 'Search boss or region' : '보스 또는 지역 검색';

  const slotTerms = useMemo(() => {
    const pool = [basePlaceholder, ...recentSearches.slice(0, 5), ...POPULAR_SEARCH_TERMS];
    return [...new Set(pool)];
  }, [basePlaceholder, recentSearches]);

  // Item #5: On focus/blur, stay completely static (no motion) and only start 2s slot motion AFTER 2 full seconds
  useEffect(() => {
    setSlotAnimated(false);
    if (value || focused || slotTerms.length <= 1) return undefined;
    const timer = setInterval(() => {
      setSlotAnimated(true);
      setSlotIdx((prev) => (prev + 1) % slotTerms.length);
    }, 2000);
    return () => clearInterval(timer);
  }, [value, focused, slotTerms.length]);

  // Fluidly expand & shrink search box width based on typed text length
  useEffect(() => {
    if (!mirrorRef.current) return;
    const textW = mirrorRef.current.offsetWidth || 0;
    const desired = Math.max(154, Math.min(360, textW + (value ? 34 : 22)));
    setBoxWidth(desired);
  }, [value, basePlaceholder]);

  const recordSearchTerm = useCallback((rawTerm) => {
    const clean = String(rawTerm || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (clean.length === 0) return;
    setRecentSearches((prev) => {
      const next = [...clean.reverse(), ...prev.filter((x) => !clean.includes(x))].slice(0, 8);
      try {
        localStorage.setItem(SCHED_SEARCH_HISTORY_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
  }, []);

  // Active token after the last comma so comma-separated multi-boss/region autocomplete works seamlessly
  const lastCommaIdx = (value || '').lastIndexOf(',');
  const activeToken = (lastCommaIdx >= 0 ? value.slice(lastCommaIdx + 1) : value || '')
    .trim()
    .toLowerCase();

  // Order: 1) Recently cut bosses in exact recent-cut order -> 2) Other bosses (가나다) -> 3) Regions
  const items = useMemo(() => {
    if (!open) return [];
    const seen = new Set();
    const out = [];

    // 1. Recently cut bosses FIRST in exact recent-cut order
    for (const rc of recentCutBosses) {
      if (!rc?.name || seen.has(rc.name)) continue;
      if (activeToken && !rc.name.toLowerCase().includes(activeToken)) continue;
      seen.add(rc.name);
      out.push({
        label: rc.name,
        color: (GRADE_META[rc.grade] || GRADE_META.heroic).color
      });
    }

    // 2. Remaining bosses from pool sorted 가나다
    const remainingBosses = [];
    for (const b of bosses) {
      if (!b.name || seen.has(b.name)) continue;
      if (activeToken && !b.name.toLowerCase().includes(activeToken)) continue;
      seen.add(b.name);
      remainingBosses.push({
        label: b.name,
        color: (GRADE_META[b.grade] || GRADE_META.heroic).color
      });
    }
    remainingBosses.sort((a, b) => a.label.localeCompare(b.label, 'ko'));
    out.push(...remainingBosses);

    // 3. Matching regions (extract both full region & top territory like '기란', '오렌', '아덴')
    if (activeToken) {
      const regionSet = new Set();
      for (const b of bosses) {
        if (!b.region) continue;
        const full = b.region.trim();
        const major = full.split('/')[0].trim();
        if (major && major.toLowerCase().includes(activeToken)) regionSet.add(major);
        if (full && full.toLowerCase().includes(activeToken)) regionSet.add(full);
      }
      [...regionSet]
        .sort((a, b) => a.localeCompare(b, 'ko'))
        .forEach((reg) => {
          if (!seen.has(reg)) {
            seen.add(reg);
            out.push({ label: reg, color: '#38BDF8' });
          }
        });
    }

    return out.slice(0, 32);
  }, [open, activeToken, bosses, recentCutBosses]);

  const close = useCallback(() => setOpen(false), []);

  const openPortal = () => {
    if (wrapRef.current) setAnchorRect(wrapRef.current.getBoundingClientRect());
    setIdx(0);
    setOpen(true);
  };

  const commit = (chosen) => {
    const prefix = lastCommaIdx >= 0 ? `${value.slice(0, lastCommaIdx + 1)} ` : '';
    const nextVal = `${prefix}${chosen}`;
    onChange(nextVal);
    recordSearchTerm(chosen);
    setOpen(false);
  };

  const activeSlotText = slotTerms[slotIdx % slotTerms.length] || basePlaceholder;
  const showSlotPlaceholder = !value && !focused;

  return (
    <>
      <div
        className="filter-field sched-boss-filter"
        ref={wrapRef}
        style={{ width: `${boxWidth}px` }}
      >
        <span ref={mirrorRef} className="sched-filter-mirror" aria-hidden="true">
          {value || basePlaceholder}
        </span>

        {showSlotPlaceholder && (
          <div className="sched-slot-placeholder" aria-hidden="true">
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
          placeholder={focused ? basePlaceholder : ''}
          autoComplete="off"
          onFocus={() => {
            setFocused(true);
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
              else if (items.length > 0) setIdx((p) => (p + 1) % items.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!open) openPortal();
              else if (items.length > 0) setIdx((p) => (p - 1 + items.length) % items.length);
            } else if ((e.key === 'Tab' || e.key === 'Enter') && hasList) {
              e.preventDefault();
              const chosen = items[idx] || items[0];
              if (chosen) commit(chosen.label);
            } else if (e.key === 'Enter') {
              recordSearchTerm(value);
              setOpen(false);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          onBlur={() => {
            setFocused(false);
            if (value.trim()) recordSearchTerm(value);
            setTimeout(() => setOpen(false), 130);
          }}
        />
        {value && (
          <button
            type="button"
            className="sched-filter-clear"
            aria-label={t.reset}
            onClick={() => onChange('')}
          >
            ×
          </button>
        )}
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

export function ServerOpenBar({
  lang = 'ko',
  serverOpenTime,
  onChangeServerTime,
  onResetAll,
  showWorldBosses,
  onToggleWorldBosses,
  showHiddenBosses = false,
  hiddenBossCount = 0,
  onToggleHiddenBosses,
  bossFilter = '',
  onChangeBossFilter,
  filterBossPool = [],
  recentCutBosses = [],
  primaryServer,
  extraServers = [],
  activeServerId = 'primary',
  favoriteServerId = 'primary',
  onSelectServer,
  onSetFavoriteServer,
  onOpenServerModal
}) {
  const t = useT(lang);
  return (
    <div className="server-bar">
      <div className="subbar-inner">
        <div className="server-open-group">
          <span className="server-label">{t.serverOpenTime}</span>
          <DoubleClickField
            className="server-time-box"
            tabular
            maxLength={5}
            value={serverOpenTime}
            displayText={serverOpenTime}
            placeholder="00:00"
            onCommit={(val) => onChangeServerTime(normalizeHHMM(val, serverOpenTime))}
          />
          <HoldWaterButton
            as="button"
            className="btn"
            durationMs={5000}
            title="5초간 유지 시 초기화"
            onComplete={onResetAll}
          >
            {t.reset}
          </HoldWaterButton>
          <button
            type="button"
            className={`btn btn-world-toggle${showWorldBosses ? ' active' : ''}`}
            title={
              showWorldBosses
                ? '월드 보스 숨기기 (스케줄은 계속 진행되며 알림만 꺼집니다)'
                : '월드 보스 함께 보기 (알림 포함)'
            }
            onClick={onToggleWorldBosses}
          >
            {t.worldBoss}
          </button>
          <button
            type="button"
            className={`btn btn-hidden-toggle${showHiddenBosses ? ' active' : ''}`}
            title={
              showHiddenBosses
                ? '숨긴 보스 카드 감추기 (숨긴 카드는 알림 없음)'
                : '눈 아이콘으로 숨긴 보스 카드 보기 (눈 아이콘 재클릭 시 숨김 해제)'
            }
            onClick={onToggleHiddenBosses}
          >
            <span>{lang === 'en' ? 'Hidden' : '숨기기'}</span>
            {hiddenBossCount > 0 && (
              <span className="hidden-count-pill tabular">{hiddenBossCount}</span>
            )}
          </button>

          <ScheduleBossFilter
            bosses={filterBossPool}
            recentCutBosses={recentCutBosses}
            value={bossFilter}
            onChange={onChangeBossFilter}
            lang={lang}
          />
        </div>
      </div>

      {/* Exposed servers strip on dedicated second row (Double-click sets favorite startup server) */}
      <div className="subbar-inner server-extra-row">
        <div className="server-extra-btn-strip">
          {primaryServer?.exposed !== false && (
            <button
              type="button"
              className={`btn btn-server-main${activeServerId === 'primary' ? ' active' : ''}${favoriteServerId === 'primary' ? ' is-favorite' : ''}`}
              data-world-group={getWorldGroupId(primaryServer?.world || '바츠')}
              title={
                favoriteServerId === 'primary'
                  ? '즐겨찾기 (첫화면 기본 서버) · 다른 서버를 더블클릭하여 변경'
                  : '클릭: 서버 전환 · 더블클릭: 첫화면 즐겨찾기 지정'
              }
              onClick={() => onSelectServer?.('primary')}
              onDoubleClick={(e) => {
                e.preventDefault();
                onSetFavoriteServer?.('primary');
              }}
            >
              {favoriteServerId === 'primary' && (
                <svg className="fav-star-icon" width="11" height="11" viewBox="0 0 24 24" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.6" aria-hidden="true">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              )}
              <ServerEmblemIcon emblem={primaryServer?.emblem || 'house'} size={14} />
              <span>
                {primaryServer?.world || '바츠'} {primaryServer?.num || 1}
              </span>
            </button>
          )}
          {extraServers
            .filter((srv) => srv.exposed !== false)
            .map((srv) => {
              const isFav = favoriteServerId === srv.id;
              return (
                <button
                  key={srv.id}
                  type="button"
                  className={`btn btn-server-extra${activeServerId === srv.id ? ' active' : ''}${isFav ? ' is-favorite' : ''}`}
                  data-world-group={getWorldGroupId(srv.world)}
                  title={
                    isFav
                      ? `${srv.world} ${srv.num} · 즐겨찾기 (첫화면 기본 서버)`
                      : `${srv.world} ${srv.num} · 클릭: 서버 전환 · 더블클릭: 첫화면 즐겨찾기 지정`
                  }
                  onClick={() => onSelectServer?.(srv.id)}
                  onDoubleClick={(e) => {
                    e.preventDefault();
                    onSetFavoriteServer?.(srv.id);
                  }}
                >
                  {isFav && (
                    <svg className="fav-star-icon" width="11" height="11" viewBox="0 0 24 24" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.6" aria-hidden="true">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  )}
                  <ServerEmblemIcon emblem={srv.emblem} size={14} />
                  <span>
                    {srv.world} {srv.num}
                  </span>
                </button>
              );
            })}
          <button
            type="button"
            className="btn btn-server-gear"
            title={t.serverSelectTitle}
            aria-label={t.serverSelectTitle}
            onClick={() => onOpenServerModal?.()}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ScheduleView({
  bosses,
  dissolvingIds,
  nowMs,
  lang = 'ko',
  selectedServer = null,
  activeServerId = 'primary',
  bossFilter = '',
  paneRef,
  onToggleExpand,
  onToggleMute,
  onToggleHide,
  onUpdateRegion,
  onCut,
  onMiss,
  onDirectTime,
  onOpenGear,
  onUpdateItem,
  onAddDraftItem,
  onDeleteItem,
  onAddBoss,
  onInteraction
}) {
  const [addHoldProgress, setAddHoldProgress] = useState(0);
  const [isAddHolding, setIsAddHolding] = useState(false);
  const [isAddAbsorbing, setIsAddAbsorbing] = useState(false);
  const [justAbsorbedId, setJustAbsorbedId] = useState(null);

  const addHoldRafRef = useRef(null);
  const addHoldStartRef = useRef(0);
  const addAbsorbTimerRef = useRef(null);
  const cardAbsorbTimerRef = useRef(null);
  const openNewGearTimerRef = useRef(null);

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

        const newId = onAddBoss?.();
        if (newId) {
          setJustAbsorbedId(newId);
          if (cardAbsorbTimerRef.current) clearTimeout(cardAbsorbTimerRef.current);
          cardAbsorbTimerRef.current = setTimeout(() => {
            setJustAbsorbedId(null);
          }, 680);

          if (openNewGearTimerRef.current) clearTimeout(openNewGearTimerRef.current);
          openNewGearTimerRef.current = setTimeout(() => {
            onOpenGear?.(newId);
          }, 200);
        }

        requestAnimationFrame(() => {
          if (paneRef.current) {
            paneRef.current.scrollTo({ top: paneRef.current.scrollHeight, behavior: 'smooth' });
          }
        });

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
  }, [isAddAbsorbing, onAddBoss, onOpenGear, paneRef]);

  useEffect(() => {
    return () => {
      if (addHoldRafRef.current) cancelAnimationFrame(addHoldRafRef.current);
      if (addAbsorbTimerRef.current) clearTimeout(addAbsorbTimerRef.current);
      if (cardAbsorbTimerRef.current) clearTimeout(cardAbsorbTimerRef.current);
      if (openNewGearTimerRef.current) clearTimeout(openNewGearTimerRef.current);
    };
  }, []);

  // Item #4: Multi-token comma-separated matching for BOTH boss names AND regions
  const filterTokens = useMemo(
    () =>
      String(bossFilter || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    [bossFilter]
  );

  const matchesBossFilter = useCallback(
    (boss) => {
      if (filterTokens.length === 0) return false;
      const bName = (boss.name || '').toLowerCase();
      const bReg = (boss.region || '').toLowerCase();
      return filterTokens.some((tok) => bName.includes(tok) || bReg.includes(tok));
    },
    [filterTokens]
  );

  // Smoothly scroll the first highlighted boss card into view when boss/region filter changes
  useEffect(() => {
    if (filterTokens.length === 0) return;
    const firstMatch = bosses.find((b) => matchesBossFilter(b));
    if (!firstMatch) return;
    const el = document.querySelector(`[data-boss-id="${firstMatch.id}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [bossFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="content-wrap schedule-wrap">
      <div className="card-list" id="scheduleList">
        {bosses.map((boss, idx) => {
          const isMatch = filterTokens.length > 0 && matchesBossFilter(boss);
          const isDim = filterTokens.length > 0 && !isMatch;
          return (
            <BossCard
              key={`${activeServerId}_${boss.id}`}
              boss={boss}
              staggerIndex={idx}
              nowMs={nowMs}
              lang={lang}
              selectedServer={selectedServer}
              isJustAbsorbed={boss.id === justAbsorbedId}
              isDissolving={Boolean(dissolvingIds?.has(boss.id))}
              isFilterMatch={isMatch}
              isFilterDim={isDim}
              onToggleExpand={onToggleExpand}
              onToggleMute={onToggleMute}
              onToggleHide={onToggleHide}
              onUpdateRegion={onUpdateRegion}
              onCut={onCut}
              onMiss={onMiss}
              onDirectTime={onDirectTime}
              onOpenGear={onOpenGear}
              onUpdateItem={onUpdateItem}
              onAddDraftItem={onAddDraftItem}
              onDeleteItem={onDeleteItem}
              onInteraction={onInteraction}
            />
          );
        })}
      </div>

      <div
        className={`settle-top-add-zone is-bottom${isAddHolding ? ' is-holding' : ''}${isAddAbsorbing ? ' is-absorbing' : ''}`}
        style={{ '--hold-p': addHoldProgress }}
      >
        <span className="settle-top-add-line left" aria-hidden="true" />
        <button
          type="button"
          className="settle-top-add-btn"
          title="0.5초간 누르면 새 보스 카드가 추가됩니다"
          aria-label="새 보스 추가 (0.5초간 길게 누르기)"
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
    </div>
  );
}
