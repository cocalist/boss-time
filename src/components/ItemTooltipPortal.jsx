import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GRADE_META, getItemIconUrls } from '../data/catalog';
import { fetchLivePrice } from '../utils/livePrice';

function DiamondIcon() {
  return (
    <svg className="tt-dia-icon" width="12" height="12" viewBox="0 0 24 24" fill="none">
      <polygon points="12 2 22 9 12 22 2 9" fill="#60A5FA" stroke="#BFDBFE" strokeWidth="1.4" />
      <polyline points="2 9 12 12 22 9" stroke="#DBEAFE" strokeWidth="1.2" />
    </svg>
  );
}

function PriceValue({ entry }) {
  if (!entry || entry[0] == null || entry[0] <= 0) {
    return (
      <span className="tt-price-val muted tabular">
        <DiamondIcon />
        <span>0</span>
      </span>
    );
  }
  const [price, _server, isWorld] = entry;
  return (
    <span className="tt-price-val tabular">
      {isWorld ? <span className="tt-world-badge">W</span> : null}
      <DiamondIcon />
      <span>{Number(price).toLocaleString('ko-KR')}</span>
    </span>
  );
}

export default function ItemTooltipPortal({ item, anchorRect, selectedServer = null }) {
  const tipRef = useRef(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999, ready: false });
  const [liveData, setLiveData] = useState(null);
  const [loadingLive, setLoadingLive] = useState(false);

  // Fetch 5-minute shared cached live price from PlayNC Open API proxy on hover
  useEffect(() => {
    if (!item) return undefined;
    let active = true;
    setLiveData(null);
    setLoadingLive(true);

    fetchLivePrice(item.id).then((res) => {
      if (!active) return;
      setLoadingLive(false);
      if (res) setLiveData(res);
    });

    return () => {
      active = false;
    };
  }, [item]);

  // Smart viewport positioning (never clipped off screen)
  useLayoutEffect(() => {
    if (!item || !anchorRect || !tipRef.current) return;
    const tipRect = tipRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 12;

    let left = anchorRect.right + gap;
    if (left + tipRect.width > vw - 12) {
      left = anchorRect.left - tipRect.width - gap;
    }
    if (left < 12) {
      left = Math.max(12, (vw - tipRect.width) / 2);
    }

    let top = anchorRect.top - 16;
    if (top + tipRect.height > vh - 12) {
      top = vh - tipRect.height - 12;
    }
    if (top < 12) top = 12;

    setPos({ left, top, ready: true });
  }, [item, anchorRect, liveData]);

  if (!item || !anchorRect) return null;

  const gm = GRADE_META[item.g] || GRADE_META.common;
  const { primary, fallback } = getItemIconUrls(item);
  const [safeEnchant, flags, collectionCount, material, weight, description, options] = item.d || [
    0,
    0,
    0,
    '',
    0,
    '',
    []
  ];

  const storable = Boolean(flags & 1);
  const tradable = Boolean(flags & 2);
  const tradableWorld = Boolean(flags & 4);

  // Merge live Open API price over archived snapshot, prioritizing the selected server/world
  const priceSource = liveData?.price || item.p || {};
  const rankList = liveData?.rank?.length ? liveData.rank : item.r || [];
  const isLive = Boolean(liveData?.live);

  const selectedWorldName = selectedServer?.world || '';
  const selectedRankEntry = selectedWorldName
    ? rankList.find((r) => String(r[0] || '').includes(selectedWorldName))
    : null;
  const effectiveNowEntry = selectedRankEntry
    ? [selectedRankEntry[1], selectedRankEntry[0], selectedRankEntry[2]]
    : priceSource.now;

  // 31-day rolling daily-average lowest traded price (22-world lowest representative)
  const history31d = liveData?.history31d || null;
  const fallbackMin =
    priceSource.min?.[0] > 0
      ? priceSource.min[0]
      : priceSource.now?.[0] > 0
        ? priceSource.now[0]
        : 0;
  const avg31dMin = history31d?.avgMin > 0 ? history31d.avgMin : fallbackMin;
  const lowest31d = history31d?.lowest31d > 0 ? history31d.lowest31d : fallbackMin;
  const historyDays = history31d?.days || (fallbackMin > 0 ? 1 : 0);
  const dailyPoints = history31d?.daily || (fallbackMin > 0 ? [{ d: '오늘', v: fallbackMin }] : []);

  // Build SVG ridge line coordinates across 31-day window (580x66, green stroke only, no fill)
  const CHART_W = 580;
  const CHART_H = 66;
  const PAD_X = 10;
  const PAD_Y = 10;
  const vals = dailyPoints.map((p) => p.v);
  const minVal = vals.length > 0 ? Math.min(...vals) : 0;
  const maxVal = vals.length > 0 ? Math.max(...vals) : 0;
  const valSpan = maxVal - minVal;

  const ridgeCoords = dailyPoints.map((p, idx) => {
    const slotIdx = 31 - dailyPoints.length + idx;
    const x = PAD_X + (slotIdx / 30) * (CHART_W - PAD_X * 2);
    const y =
      valSpan > 0
        ? CHART_H - PAD_Y - ((p.v - minVal) / valSpan) * (CHART_H - PAD_Y * 2)
        : CHART_H / 2;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const ridgePath =
    ridgeCoords.length >= 2
      ? ridgeCoords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ')
      : ridgeCoords.length === 1
        ? `M ${Math.max(PAD_X, ridgeCoords[0].x - 24)} ${ridgeCoords[0].y} L ${ridgeCoords[0].x} ${ridgeCoords[0].y}`
        : '';
  const lastRidgePt = ridgeCoords.length > 0 ? ridgeCoords[ridgeCoords.length - 1] : null;

  return createPortal(
    <div
      ref={tipRef}
      className={`item-tooltip-portal${pos.ready ? ' open' : ''}`}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
    >
      <div className="tt-grid">
        {/* LEFT COLUMN: 아이템 정보 */}
        <div className="tt-left">
          <div className="tt-item-head">
            <div className="tt-icon-frame" style={{ borderColor: gm.color }}>
              <img
                src={primary}
                alt={item.n}
                onError={(e) => {
                  if (fallback && e.currentTarget.src !== fallback) {
                    e.currentTarget.src = fallback;
                  }
                }}
              />
            </div>
            <div className="tt-head-text">
              <div className="tt-name-line">
                <span className="tt-enchant tabular">+0</span>
                <span className="tt-item-name" style={{ color: gm.color }}>
                  {item.n}
                </span>
              </div>
              <div className="tt-flags">
                {storable && <span className="tt-flag">창고</span>}
                {tradable && <span className="tt-flag">거래</span>}
                {tradableWorld && <span className="tt-flag">월드</span>}
                {safeEnchant > 0 && <span className="tt-flag tabular">안전 +{safeEnchant}</span>}
                {collectionCount > 0 && (
                  <span className="tt-flag tabular">컬렉션 {collectionCount}</span>
                )}
              </div>
            </div>
          </div>

          <div className="tt-section-bar">아이템 정보</div>

          <div className="tt-specs">
            <div className="tt-spec-row">
              <span className="tt-spec-k">카테고리</span>
              <span className="tt-spec-v">{item.cat || '-'}</span>
            </div>

            {options && options.length > 0 && (
              <div className="tt-spec-row">
                <span className="tt-spec-k">효과</span>
                <div className="tt-options-list">
                  {options.map((opt, idx) => {
                    const [optName, optOrigin, optDesc] = opt;
                    return (
                      <div key={idx} className="tt-opt-entry">
                        <div className="tt-opt-line">
                          {optName}
                          {optOrigin ? ` ${optOrigin}` : ''}
                        </div>
                        {optDesc && <div className="tt-opt-desc">{optDesc}</div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {material && (
              <div className="tt-spec-row">
                <span className="tt-spec-k">재질</span>
                <span className="tt-spec-v">{material}</span>
              </div>
            )}

            {weight > 0 && (
              <div className="tt-spec-row">
                <span className="tt-spec-k">무게</span>
                <span className="tt-spec-v tabular">{weight}</span>
              </div>
            )}

            {description && (
              <div className="tt-spec-row">
                <span className="tt-spec-k">설명</span>
                <span className="tt-spec-v tt-desc">{description}</span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: 시세 정보 + 서버별 현 최저가 비교 */}
        <div className="tt-right">
          <div className="tt-section-bar tt-section-bar-flex">
            <span>
              시세 정보
              {selectedServer?.world ? (
                <span className="tt-server-tag"> · {selectedServer.world} {selectedServer.num}</span>
              ) : null}
            </span>
            <span className={`tt-live-pill${isLive ? ' live' : ''}`}>
              {loadingLive ? '조회중' : isLive ? '실시간 · 5분 캐시' : '아카이브'}
            </span>
          </div>

          <div className="tt-price-table">
            <div className="tt-price-row">
              <span className="tt-price-k">
                {selectedServer?.world ? `${selectedServer.world} 현 최저가` : '현 최저가'}
              </span>
              <PriceValue entry={effectiveNowEntry} />
            </div>
            <div className="tt-price-row">
              <span className="tt-price-k">최저 거래단가</span>
              <PriceValue entry={priceSource.min} />
            </div>
            <div className="tt-price-row">
              <span className="tt-price-k">최고 거래단가</span>
              <PriceValue entry={priceSource.max} />
            </div>
            <div className="tt-price-row">
              <span className="tt-price-k">평균 거래단가</span>
              <PriceValue
                entry={priceSource.avg != null ? [priceSource.avg, '', 1] : null}
              />
            </div>
            <div className="tt-price-row">
              <span className="tt-price-k">마지막 거래단가</span>
              <PriceValue entry={priceSource.last} />
            </div>
          </div>

          <div className="tt-section-bar" style={{ marginTop: '12px' }}>
            서버별 현 최저가 비교
          </div>

          <div className="tt-rank-list">
            {rankList.length === 0 ? (
              <div className="tt-rank-empty">등록된 매물 없음</div>
            ) : (
              rankList.map((r, idx) => {
                const [svrName, price, isWorld] = r;
                const isSelectedRow = Boolean(
                  selectedWorldName && String(svrName || '').includes(selectedWorldName)
                );
                return (
                  <div
                    key={`${svrName}_${idx}`}
                    className={`tt-rank-row${isSelectedRow ? ' is-selected-server' : ''}`}
                  >
                    <span className="tt-rank-left">
                      <span className="tt-rank-num tabular">{idx + 1}</span>
                      <span className="tt-rank-svr">
                        {svrName}
                        {isWorld ? ' 월드' : ''}
                      </span>
                    </span>
                    <span className="tt-price-val tabular">
                      {isWorld ? <span className="tt-world-badge">W</span> : null}
                      <DiamondIcon />
                      <span>{Number(price).toLocaleString('ko-KR')}</span>
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM FULL-WIDTH: 최근 거래된 최저가 (최근 31일 1일 평균 최저가) */}
      <div className="tt-history-box">
        <div className="tt-section-bar tt-section-bar-flex">
          <span>최근 거래된 최저가</span>
          <span className="tt-history-sub tabular">
            최근 31일 · 1일 평균 최저가{historyDays > 0 ? ` (${historyDays}/31일)` : ''}
          </span>
        </div>

        <div className="tt-history-body">
          <div className="tt-history-metrics">
            <div className="tt-history-metric">
              <span className="tt-history-label">1일 평균 최저가</span>
              {avg31dMin > 0 ? (
                <span className="tt-price-val tt-history-main-val tabular">
                  <span className="tt-world-badge">W</span>
                  <DiamondIcon />
                  <span>{Number(avg31dMin).toLocaleString('ko-KR')}</span>
                </span>
              ) : (
                <span className="tt-price-val muted tabular">
                  <DiamondIcon />
                  <span>0</span>
                </span>
              )}
            </div>

            {lowest31d > 0 && (
              <div className="tt-history-metric">
                <span className="tt-history-label">31일 최저</span>
                <span className="tt-price-val tabular">
                  <DiamondIcon />
                  <span>{Number(lowest31d).toLocaleString('ko-KR')}</span>
                </span>
              </div>
            )}
          </div>

          <div className="tt-history-chart-wrap" aria-hidden="true">
            <svg
              className="tt-history-chart"
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              preserveAspectRatio="none"
            >
              <line x1="0" y1="11" x2={CHART_W} y2="11" className="tt-chart-grid" />
              <line x1="0" y1="33" x2={CHART_W} y2="33" className="tt-chart-grid" />
              <line x1="0" y1="55" x2={CHART_W} y2="55" className="tt-chart-grid" />
              {ridgePath && (
                <path
                  d={ridgePath}
                  fill="none"
                  stroke="#22C55E"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="tt-chart-ridge"
                />
              )}
              {lastRidgePt && (
                <circle
                  cx={lastRidgePt.x}
                  cy={lastRidgePt.y}
                  r="3.2"
                  fill="#22C55E"
                  stroke="#DCFCE7"
                  strokeWidth="1.2"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
