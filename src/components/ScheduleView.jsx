import React, { useCallback, useState } from 'react';
import { GRADE_META, ITEM_CATALOG } from '../data/catalog';
import {
  MIN,
  formatHMS,
  formatNumber,
  formatRemain,
  normalizeHHMM,
  parseDirectTimeToMs
} from '../utils/time';
import DoubleClickField from './DoubleClickField';
import HoldWaterButton from './HoldWaterButton';
import ItemArt from './ItemArt';

function getRegisteredItemCount(boss) {
  return boss.items.filter((it) => (it.name && it.name.trim()) || Number(it.price) > 0).length;
}

// X-patterned crimson droplets along slash 1 (-28deg) and slash 2 (+28deg)
const BLOOD_DROPS = [
  // Axis 1 (top-left -> bottom-right)
  { tx: '-32px', ty: '-16px', sz: '4px', delay: '0.04s' },
  { tx: '-20px', ty: '-11px', sz: '5px', delay: '0.06s' },
  { tx: '-12px', ty: '-4px', sz: '3.5px', delay: '0.05s' },
  { tx: '15px', ty: '8px', sz: '4.5px', delay: '0.07s' },
  { tx: '27px', ty: '15px', sz: '5.5px', delay: '0.06s' },
  { tx: '38px', ty: '19px', sz: '3.5px', delay: '0.09s' },
  // Axis 2 (top-right -> bottom-left)
  { tx: '30px', ty: '-15px', sz: '4.5px', delay: '0.18s' },
  { tx: '18px', ty: '-10px', sz: '5px', delay: '0.19s' },
  { tx: '9px', ty: '-5px', sz: '3.5px', delay: '0.17s' },
  { tx: '-14px', ty: '9px', sz: '4.5px', delay: '0.20s' },
  { tx: '-26px', ty: '15px', sz: '5.5px', delay: '0.21s' },
  { tx: '-36px', ty: '18px', sz: '3.5px', delay: '0.23s' }
];

function BossCard({
  boss,
  nowMs,
  onToggleExpand,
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
  const [directVal, setDirectVal] = useState('');
  const [slashAnim, setSlashAnim] = useState(0);
  const [zzzAnim, setZzzAnim] = useState(0);
  const [draft, setDraft] = useState({ name: '', price: '', memo: '' });

  const diff = boss.nextSpawnAt - nowMs;
  let pillClass = 'remain-pill tabular';
  if (diff <= 0) pillClass += ' overdue';
  else if (diff <= 1 * MIN) pillClass += ' soon-1m';
  else if (diff <= 5 * MIN) pillClass += ' soon-5m';

  const regCount = getRegisteredItemCount(boss);

  const getItemCandidates = useCallback(
    (q) =>
      ITEM_CATALOG.filter((it) => !q || it.name.toLowerCase().includes(q))
        .slice(0, 12)
        .map((it) => ({ label: it.name, color: GRADE_META[it.grade].color })),
    []
  );

  const handleCutClick = () => {
    if (boss.actionLocked) return;
    onCut(boss.id);
    const id = Date.now();
    setSlashAnim(id);
    setTimeout(() => setSlashAnim((cur) => (cur === id ? 0 : cur)), 1750);
  };

  const handleMissClick = () => {
    if (boss.actionLocked) return;
    onMiss(boss.id);
    const id = Date.now();
    setZzzAnim(id);
    setTimeout(() => setZzzAnim((cur) => (cur === id ? 0 : cur)), 2950);
  };

  const commitDirect = () => {
    if (!directVal.trim()) return;
    const ms = parseDirectTimeToMs(directVal);
    if (ms !== null) {
      onDirectTime(boss.id, ms);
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

  return (
    <div className={`boss-card${boss.expanded ? ' expanded' : ''}`}>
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
            <span className="grade-dot" data-grade={boss.grade} />
            <span className={`boss-name-wrap${slashAnim ? ' slashed' : ''}`}>
              <span className="boss-name">{boss.name}</span>
              {slashAnim !== 0 && (
                <span className="slash-x-layer" key={`slash-${slashAnim}`}>
                  <span className="slash-beam slash-1" />
                  <span className="slash-beam slash-2" />
                  {BLOOD_DROPS.map((d, i) => (
                    <span
                      key={i}
                      className="blood-drop"
                      style={{
                        '--tx': d.tx,
                        '--ty': d.ty,
                        '--sz': d.sz,
                        '--delay': d.delay
                      }}
                    />
                  ))}
                </span>
              )}
              {zzzAnim !== 0 && (
                <span className="zzz-layer" key={`zzz-${zzzAnim}`}>
                  <span className="zzz-char z1">z</span>
                  <span className="zzz-char z2">z</span>
                  <span className="zzz-char z3">Z</span>
                </span>
              )}
            </span>
            <span className="spawn-prob tabular">{boss.prob}%</span>
            {regCount > 0 && <span className="item-count-badge tabular">{regCount}</span>}
          </div>

          <div className="time-block">
            <span className="next-time tabular">{formatHMS(boss.nextSpawnAt)}</span>
            <span className={pillClass}>{formatRemain(diff)}</span>
          </div>
        </div>

        <div className="action-group">
          <button
            className="btn btn-cut"
            type="button"
            disabled={boss.actionLocked}
            onClick={handleCutClick}
          >
            컷
          </button>
          <button
            className="btn btn-miss"
            type="button"
            disabled={boss.actionLocked}
            onClick={handleMissClick}
          >
            멍
            {boss.missCount > 0 && <span className="miss-count tabular">{boss.missCount}</span>}
          </button>
        </div>

        <div className="direct-time-wrap">
          <input
            className="direct-time-input tabular"
            type="text"
            maxLength={8}
            placeholder="시간 직접입력"
            value={directVal}
            onChange={(e) => {
              onInteraction();
              setDirectVal(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDirect();
                e.currentTarget.blur();
              }
            }}
            onBlur={commitDirect}
          />
        </div>

        <button
          className="gear-btn"
          type="button"
          aria-label="보스 설정"
          onClick={() => {
            onInteraction();
            onOpenGear(boss.id);
          }}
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
      </div>

      <div className="card-drawer-wrap">
        <div className="card-drawer-inner">
          <div className="card-drawer">
            {boss.items.map((it) => (
              <div className="drawer-item-row" key={it.id}>
                <div className="item-thumb-sm">
                  <ItemArt itemName={it.name} size={54} />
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
                <ItemArt itemName={draft.name} size={54} />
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
  );
}

export function ServerOpenBar({ serverOpenTime, onChangeServerTime, onResetAll }) {
  return (
    <div className="server-bar">
      <div className="subbar-inner">
        <div className="server-open-group">
          <span className="server-label">서버 오픈 시간</span>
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
            초기화
          </HoldWaterButton>
        </div>
      </div>
    </div>
  );
}

export default function ScheduleView({
  bosses,
  nowMs,
  paneRef,
  onToggleExpand,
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
  const handleAddBossComplete = () => {
    onAddBoss();
    requestAnimationFrame(() => {
      if (paneRef.current) {
        paneRef.current.scrollTo({ top: paneRef.current.scrollHeight, behavior: 'smooth' });
      }
    });
  };

  return (
    <div className="content-wrap schedule-wrap">
      <div className="card-list" id="scheduleList">
        {bosses.map((boss) => (
          <BossCard
            key={boss.id}
            boss={boss}
            nowMs={nowMs}
            onToggleExpand={onToggleExpand}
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
        ))}
      </div>

      <HoldWaterButton
        as="div"
        className="add-zone"
        innerClassName="add-ghost"
        durationMs={3000}
        title="3초간 유지 시 추가"
        onComplete={handleAddBossComplete}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        <span>새 보스 추가</span>
      </HoldWaterButton>
    </div>
  );
}
