import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GRADE_META, ITEM_CATALOG, getItemIconUrls } from '../data/catalog';
import { fetchLivePrice } from '../utils/livePrice';
import { formatDotDateTime } from '../utils/time';

export const NORMAL_TABLE = [
  { grade: 'uncommon', pct: 45 },
  { grade: 'rare', pct: 30 },
  { grade: 'heroic', pct: 15 },
  { grade: 'legend', pct: 7 },
  { grade: 'mythic', pct: 3 }
];

export const LUCKY_1PCT_TABLE = [
  { grade: 'uncommon', pct: 35 },
  { grade: 'rare', pct: 27 },
  { grade: 'heroic', pct: 20 },
  { grade: 'legend', pct: 12 },
  { grade: 'mythic', pct: 5 },
  { grade: 'unique', pct: 1 }
];

export const REWARD_MAP = {
  legend: { days: 3, labelKo: '구독 +3일', labelEn: '+3d Sub' },
  mythic: { days: 7, labelKo: '구독 +7일', labelEn: '+7d Sub' },
  unique: { days: 180, labelKo: '구독 +6개월', labelEn: '+6m Sub' }
};

function rollFromTable(table) {
  const r = Math.random() * 100;
  let acc = 0;
  for (let i = 0; i < table.length; i += 1) {
    acc += table[i].pct;
    if (r < acc) return table[i].grade;
  }
  return table[table.length - 1].grade;
}

const EQUIP_CAT_KEYWORDS = [
  '검', '도', '활', '지팡이', '오브', '창', '석궁', '체인', '레이피어', '마도서', '단검', '이도류',
  '투구', '갑옷', '각반', '장갑', '부츠', '망토', '시길', '벨트', '티셔츠', '목걸이', '반지', '귀걸이', '팔찌', '브로치', '아가시온'
];

// Exclude any '초월' equipment from Gacha pool (Item #8)
function isEligibleGachaEquip(it) {
  if (!it || !it.n || !it.cat) return false;
  if (/초월/.test(it.n)) return false;
  return EQUIP_CAT_KEYWORDS.some((kw) => it.cat.includes(kw));
}

function buildEquipmentPools() {
  const pools = {
    uncommon: [],
    rare: [],
    heroic: [],
    legend: [],
    mythic: [],
    unique: []
  };

  for (let i = 0; i < ITEM_CATALOG.length; i += 1) {
    const it = ITEM_CATALOG[i];
    if (!pools[it.g]) continue;
    if (isEligibleGachaEquip(it)) pools[it.g].push(it);
  }

  ['uncommon', 'rare', 'heroic', 'legend', 'mythic'].forEach((g) => {
    if (pools[g].length === 0) {
      pools[g] = ITEM_CATALOG.filter((it) => it.g === g && !/초월/.test(it.n || ''));
    }
  });

  const dragonTop = pools.mythic.filter((it) =>
    /안타라스|발라카스|파푸리온|린드비오르/.test(it.n)
  );
  pools.unique = (dragonTop.length > 0 ? dragonTop : pools.mythic.slice(0, 12)).map((it) => ({
    ...it,
    g: 'unique',
    n: `${it.n} [유일]`
  }));

  return pools;
}

const EQUIP_POOLS = buildEquipmentPools();

function rollCardOutcome(isLuckySeat) {
  const grade = rollFromTable(isLuckySeat ? LUCKY_1PCT_TABLE : NORMAL_TABLE);
  const pool = EQUIP_POOLS[grade] || EQUIP_POOLS.rare;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return {
    grade,
    item: picked,
    reward: REWARD_MAP[grade] || null,
    serial: String((picked?.id || 1000) % 9999).padStart(4, '0')
  };
}

export function resolveCardForDirection(card, flipDir = 'right') {
  if (!card) return card;
  if (card.drawnAt) return card;
  const dirKey = flipDir === 'left' || flipDir === 'down' ? 'left' : 'right';
  const variant = card.variants?.[dirKey];
  if (!variant) return card;
  return {
    ...card,
    grade: variant.grade,
    item: variant.item,
    reward: variant.reward,
    serial: variant.serial,
    resolvedDir: dirKey
  };
}

export function generateThreeGachaCards() {
  // 1% lucky seat is determined ONLY across the 3 card seats
  const luckyTriggered = Math.random() < 0.01;
  const luckySeatIdx = luckyTriggered ? Math.floor(Math.random() * 3) : -1;

  const seatOrder = [0, 1, 2];
  for (let i = seatOrder.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [seatOrder[i], seatOrder[j]] = [seatOrder[j], seatOrder[i]];
  }

  // Each card carries 2 independent directional rolls (left-to-right vs right-to-left)
  // using LUCKY_1PCT_TABLE if that seat is the 1% lucky seat, or NORMAL_TABLE otherwise
  return seatOrder.map((seatPos, slotIdx) => {
    const isLuckySeat = seatPos === luckySeatIdx;
    const rightRoll = rollCardOutcome(isLuckySeat);
    const leftRoll = rollCardOutcome(isLuckySeat);
    return {
      uid: `gc_${Date.now()}_${slotIdx}_${Math.random().toString(36).slice(2, 6)}`,
      slotIdx,
      isLuckySeat,
      grade: rightRoll.grade,
      item: rightRoll.item,
      reward: rightRoll.reward,
      serial: rightRoll.serial,
      variants: {
        right: rightRoll,
        left: leftRoll
      },
      drawnAt: null,
      drawnBy: ''
    };
  });
}

export function generateTutorialDemoCards(cycle = 0) {
  const demoGrades = ['heroic', 'legend', 'mythic', 'unique'];
  const featuredGrade = demoGrades[cycle % demoGrades.length];
  const isLuckyDemo = featuredGrade === 'unique';
  return [0, 1, 2].map((slotIdx) => {
    const g = slotIdx === cycle % 3 ? featuredGrade : demoGrades[(cycle + slotIdx + 1) % 3];
    const pool = EQUIP_POOLS[g] || EQUIP_POOLS.heroic;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return {
      uid: `gc_demo_${Date.now()}_${cycle}_${slotIdx}`,
      slotIdx,
      isLuckySeat: isLuckyDemo && slotIdx === cycle % 3,
      grade: g,
      item: picked,
      reward: REWARD_MAP[g] || null,
      serial: String((picked?.id || 1000) % 9999).padStart(4, '0'),
      drawnAt: null,
      drawnBy: ''
    };
  });
}

export function createStarterDrawnCards(ownerId = '내캐릭', now = Date.now()) {
  const DAY = 86400 * 1000;
  const specs = [
    { grade: 'legend', daysAgo: 1, hOff: 2 },
    { grade: 'heroic', daysAgo: 2, hOff: 5 },
    { grade: 'mythic', daysAgo: 3, hOff: 1 },
    { grade: 'rare', daysAgo: 4, hOff: 4 }
  ];
  return specs.map((sp, idx) => {
    const pool = EQUIP_POOLS[sp.grade] || EQUIP_POOLS.rare;
    const picked = pool[idx % pool.length];
    return {
      uid: `gc_seed_${idx}`,
      slotIdx: idx % 3,
      isLuckySeat: sp.grade === 'mythic',
      grade: sp.grade,
      item: picked,
      reward: REWARD_MAP[sp.grade] || null,
      serial: String((picked?.id || 1000) % 9999).padStart(4, '0'),
      drawnAt: now - sp.daysAgo * DAY - sp.hOff * 3600 * 1000,
      drawnBy: ownerId
    };
  });
}

export function HoloPokemonCard({
  card,
  flipped = true,
  selected = false,
  dimmed = false,
  interactiveDrag = false,
  justRevealed = false,
  lang = 'ko',
  selectedServer = null,
  onReveal
}) {
  const cardRef = useRef(null);
  const [tiltStyle, setTiltStyle] = useState({});
  const [dragState, setDragState] = useState(null); // { dx, dy, rotX, rotY, dir, axis, progress }
  const [localFlipDir, setLocalFlipDir] = useState(null);
  const [flipPhase, setFlipPhase] = useState('idle'); // 'idle' | 'flipping' | 'settling'
  const [livePrice, setLivePrice] = useState(null);
  const flipPhaseTimerRef = useRef(null);
  const settleTimerRef = useRef(null);

  useEffect(
    () => () => {
      clearTimeout(flipPhaseTimerRef.current);
      clearTimeout(settleTimerRef.current);
    },
    []
  );

  // Reset local flip direction & tilt phase whenever a fresh unflipped round starts
  useEffect(() => {
    if (!flipped) {
      setLocalFlipDir(null);
      setFlipPhase('idle');
      clearTimeout(flipPhaseTimerRef.current);
      clearTimeout(settleTimerRef.current);
    }
  }, [flipped, card?.uid]);

  const effectiveFlipDirForCard = localFlipDir || card?.flipDir || 'right';
  const activeCard = resolveCardForDirection(card, effectiveFlipDirForCard);
  const item = activeCard?.item;
  const gm = GRADE_META[activeCard?.grade] || GRADE_META.rare;
  const { primary, fallback } = getItemIconUrls(item);
  const [safeEnchant, flags, _coll, material, weight, description, options] = item?.d || [
    0,
    0,
    0,
    '',
    0,
    '',
    []
  ];

  // Fetch PlayNC live price when card is revealed
  useEffect(() => {
    if (!flipped || !item?.id) return undefined;
    let alive = true;
    fetchLivePrice(item.id).then((res) => {
      if (alive && res) setLivePrice(res);
    });
    return () => {
      alive = false;
    };
  }, [flipped, item?.id]);

  // True 4-way physical drag-to-flip reveal (Left, Right, Up, Down).
  // Card rotates strictly along the user's drag direction (Y-axis for Left/Right, X-axis for Up/Down),
  // triggering reveal at 95% (5% before 90deg half-flip) and continuing in that exact direction.
  const handlePointerDown = (e) => {
    if (!interactiveDrag || flipped || e.button !== 0) return;
    const el = cardRef.current;
    if (!el) return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const rect = el.getBoundingClientRect();
    const halfFlipDist = Math.max(96, Math.min(rect.width || 250, rect.height || 355) * 0.46);
    const triggerRatio = 0.95; // 5% before 90deg half-flip
    let triggered = false;
    let latestRatio = 0;
    let latestDir = 'right';

    setDragState({ dx: 0, dy: 0, rotX: 0, rotY: 0, dir: 'right', axis: 'y', progress: 0 });

    const resolveDir = (dx, dy) => {
      if (Math.abs(dx) >= Math.abs(dy)) {
        return { dir: dx >= 0 ? 'right' : 'left', axis: 'y' };
      }
      return { dir: dy <= 0 ? 'up' : 'down', axis: 'x' };
    };

    const triggerRevealNow = (dir) => {
      triggered = true;
      cleanup();
      const curRect = cardRef.current?.getBoundingClientRect() || rect;
      setDragState(null);
      setLocalFlipDir(dir);
      // Item #2: Reset tilt strictly to neutral default while flipping so mouse tilt never stalls rotation,
      // then transition slowly into mouse-tracking tilt after flip finishes.
      setTiltStyle({
        '--rx': '0deg',
        '--ry': '0deg',
        '--mx': '50%',
        '--my': '50%',
        '--sx': '0px',
        '--sy': '18px',
        '--shadow-alpha': '0.32',
        '--holo-angle': '118deg',
        '--holo-opacity': '0'
      });
      setFlipPhase('flipping');
      const resolvedCard = resolveCardForDirection(card, dir);
      const g = resolvedCard?.grade;
      const flipMs =
        g === 'unique' || g === 'mythic'
          ? 1240
          : g === 'legend'
            ? 1060
            : g === 'heroic'
              ? 860
              : 700;
      clearTimeout(flipPhaseTimerRef.current);
      clearTimeout(settleTimerRef.current);
      flipPhaseTimerRef.current = setTimeout(() => {
        setFlipPhase('settling');
        settleTimerRef.current = setTimeout(() => {
          setFlipPhase('idle');
        }, 560);
      }, flipMs);
      onReveal?.(curRect, dir);
    };

    const onMove = (ev) => {
      if (triggered) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / halfFlipDist;
      const { dir, axis } = resolveDir(dx, dy);
      latestRatio = ratio;
      latestDir = dir;

      if (ratio >= triggerRatio) {
        triggerRevealNow(dir);
        return;
      }

      const clamped = Math.min(triggerRatio, ratio);
      let rotX = 0;
      let rotY = 0;
      if (axis === 'y') {
        rotY = (dir === 'right' ? 1 : -1) * clamped * 90;
        rotX = (-dy / Math.max(1, dist)) * clamped * 10;
      } else {
        rotX = (dir === 'up' ? 1 : -1) * clamped * 90;
        rotY = (dx / Math.max(1, dist)) * clamped * 10;
      }

      setDragState({
        dx: dx * 0.34,
        dy: dy * 0.34,
        rotX,
        rotY,
        dir,
        axis,
        progress: clamped
      });
    };

    const onUp = () => {
      cleanup();
      if (!triggered) {
        if (latestRatio >= triggerRatio) {
          triggerRevealNow(latestDir);
        } else {
          setDragState(null);
        }
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleMouseMove = (e) => {
    if (dragState || flipPhase === 'flipping') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ryNum = (px - 0.5) * 24;
    const rxNum = (0.5 - py) * 22;
    const ry = ryNum.toFixed(2);
    const rx = rxNum.toFixed(2);
    const mx = `${(px * 100).toFixed(1)}%`;
    const my = `${(py * 100).toFixed(1)}%`;
    const angle = `${(110 + (px - 0.5) * 70 + (py - 0.5) * 35).toFixed(1)}deg`;
    const sx = `${(-ryNum * 1.45).toFixed(1)}px`;
    const sy = `${(20 + rxNum * 1.25).toFixed(1)}px`;

    setTiltStyle({
      '--rx': `${rx}deg`,
      '--ry': `${ry}deg`,
      '--mx': mx,
      '--my': my,
      '--sx': sx,
      '--sy': sy,
      '--shadow-alpha': '0.58',
      '--holo-angle': angle,
      '--holo-opacity': '1'
    });
  };

  const handleMouseLeave = () => {
    if (dragState || flipPhase === 'flipping') return;
    setTiltStyle({
      '--rx': '0deg',
      '--ry': '0deg',
      '--mx': '50%',
      '--my': '50%',
      '--sx': '0px',
      '--sy': '18px',
      '--shadow-alpha': '0.32',
      '--holo-angle': '118deg',
      '--holo-opacity': '0'
    });
  };

  const priceSource = livePrice?.price || item?.p || {};
  const rankList = livePrice?.rank?.length ? livePrice.rank : item?.r || [];
  const selectedWorld = selectedServer?.world || '';
  const serverRank = selectedWorld
    ? rankList.find((r) => String(r[0] || '').includes(selectedWorld))
    : null;
  const displayPrice =
    serverRank?.[1] || priceSource.now?.[0] || priceSource.min?.[0] || priceSource.last?.[0] || 0;

  const gradeLabel = lang === 'en' ? gm.labelEn || gm.label : gm.label;

  const effectiveFlipDir = dragState?.dir || localFlipDir || card?.flipDir || 'right';
  const effectiveAxis =
    dragState?.axis || (effectiveFlipDir === 'up' || effectiveFlipDir === 'down' ? 'x' : 'y');
  const flipSign = effectiveFlipDir === 'left' || effectiveFlipDir === 'down' ? -1 : 1;

  const isFlippingNow = flipPhase === 'flipping';
  const isTiltSettling = flipPhase === 'settling';

  const mergedStyle = dragState
    ? {
        ...tiltStyle,
        '--flip-sign': flipSign,
        '--drag-x': `${dragState.dx.toFixed(1)}px`,
        '--drag-y': `${dragState.dy.toFixed(1)}px`,
        '--drag-rot-y': `${dragState.rotY.toFixed(1)}deg`,
        '--drag-rot-x': `${dragState.rotX.toFixed(1)}deg`,
        '--drag-p': dragState.progress.toFixed(3)
      }
    : isFlippingNow
      ? {
          '--rx': '0deg',
          '--ry': '0deg',
          '--mx': '50%',
          '--my': '50%',
          '--sx': '0px',
          '--sy': '18px',
          '--shadow-alpha': '0.32',
          '--holo-angle': '118deg',
          '--holo-opacity': '0',
          '--flip-sign': flipSign
        }
      : {
          ...tiltStyle,
          '--flip-sign': flipSign
        };

  const activeGrade = activeCard?.grade || card?.grade;
  const isSpecialBurst =
    justRevealed &&
    (activeGrade === 'heroic' ||
      activeGrade === 'legend' ||
      activeGrade === 'mythic' ||
      activeGrade === 'unique');

  const isUniqueDrawn = Boolean(flipped && selected && activeGrade === 'unique');

  return (
    <div
      ref={cardRef}
      className={`gacha-card-stage flip-axis-${effectiveAxis} flip-dir-${effectiveFlipDir}${flipped ? ' flipped' : ''}${selected ? ' selected' : ''}${dimmed ? ' dimmed' : ''}${dragState ? ' is-dragging' : ''}${isFlippingNow ? ' is-flipping' : ''}${isTiltSettling ? ' is-tilt-settling' : ''}${isSpecialBurst ? ` reveal-burst burst-${activeGrade}` : ''}${isUniqueDrawn ? ' is-unique-drawn' : ''}`}
      data-grade={activeGrade}
      style={mergedStyle}
      onPointerDown={handlePointerDown}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className="poke-cast-shadow" aria-hidden="true" />
      {isSpecialBurst && <span className={`gacha-burst-ring burst-${activeGrade}`} aria-hidden="true" />}

      <div className="gacha-card-3d">
        {/* CARD BACK */}
        <div className="gacha-face gacha-back">
          <div className="gacha-back-frame">
            <div className="gacha-back-ring" />
            <div className="gacha-back-emblem">
              <span className="gacha-back-brand">BOSS TIME</span>
              <span className="gacha-back-sub">LUCKY CARD</span>
              <span className="gacha-back-num tabular">0{(card?.slotIdx ?? 0) + 1}</span>
            </div>
          </div>
          <div className="poke-glare" aria-hidden="true" />
        </div>

        {/* CARD FRONT (Pokemon TCG Style Equipment Card) */}
        <div className={`gacha-face gacha-front grade-${activeGrade}`}>
          <div className="poke-card-inner">
            <div className="poke-header">
              <span className="poke-grade-pill" style={{ '--gc': gm.color }}>
                {gradeLabel}
              </span>
              <span className="poke-name" title={item?.n}>
                {item?.n}
              </span>
              {safeEnchant > 0 && <span className="poke-safe tabular">+{safeEnchant}</span>}
            </div>

            <div className="poke-art-stage">
              <div className="poke-art-aura" style={{ '--gc': gm.color }} />
              {primary && (
                <img
                  className="poke-art-img"
                  src={primary}
                  alt={item?.n || ''}
                  onError={(e) => {
                    if (fallback && e.currentTarget.src !== fallback) {
                      e.currentTarget.src = fallback;
                    }
                  }}
                />
              )}
              <span className="poke-cat-chip">{item?.cat || '장비'}</span>
              {card?.isLuckySeat && <span className="poke-lucky-chip">1% LUCKY</span>}
            </div>

            <div className="poke-stats-panel">
              {options && options.length > 0 ? (
                options.slice(0, 3).map((opt, idx) => (
                  <div key={idx} className="poke-stat-row">
                    <span className="poke-stat-k">{opt[0]}</span>
                    {opt[1] && <span className="poke-stat-v tabular">{opt[1]}</span>}
                  </div>
                ))
              ) : (
                <div className="poke-stat-row">
                  <span className="poke-stat-k">{item?.cat || '장비'}</span>
                  <span className="poke-stat-v">{gradeLabel}</span>
                </div>
              )}

              <div className="poke-meta-line">
                {material && <span>{material}</span>}
                {weight > 0 && <span className="tabular">WT {weight}</span>}
                {Boolean(flags & 2) && <span>거래</span>}
                {Boolean(flags & 4) && <span>월드</span>}
              </div>

              {description && <p className="poke-desc">{description}</p>}
            </div>

            <div className="poke-footer">
              <span className="poke-price tabular">
                <svg className="tt-dia-icon" width="11" height="11" viewBox="0 0 24 24" fill="none">
                  <polygon
                    points="12 2 22 9 12 22 2 9"
                    fill="#60A5FA"
                    stroke="#BFDBFE"
                    strokeWidth="1.4"
                  />
                  <polyline points="2 9 12 12 22 9" stroke="#DBEAFE" strokeWidth="1.2" />
                </svg>
                <span>{displayPrice > 0 ? Number(displayPrice).toLocaleString('ko-KR') : '-'}</span>
              </span>
              {activeCard?.reward ? (
                <span className="poke-reward-pill">
                  {lang === 'en' ? activeCard.reward.labelEn : activeCard.reward.labelKo}
                </span>
              ) : (
                <span className="poke-serial tabular">#{activeCard?.serial || '0000'}</span>
              )}
            </div>

            {(card?.drawnAt || card?.drawnBy) && (
              <div className="poke-engrave-bar tabular">
                <span className="poke-engrave-time">
                  {card.drawnAt ? formatDotDateTime(card.drawnAt) : ''}
                </span>
                <span className="poke-engrave-id">{card.drawnBy || ''}</span>
              </div>
            )}
          </div>

          <div className="poke-holo" aria-hidden="true" />
          <div className="poke-glare" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

// 1/4-Scale Mini Card used in Gacha bottom gallery & Showcase cylindrical infinite ticker
export function MiniGachaCard({ card, lang = 'ko', onClick }) {
  const item = card?.item;
  const gm = GRADE_META[card?.grade] || GRADE_META.rare;
  const { primary, fallback } = getItemIconUrls(item);
  const gradeLabel = lang === 'en' ? gm.labelEn || gm.label : gm.label;

  return (
    <button
      type="button"
      className={`mini-gacha-card grade-${card?.grade}`}
      title={`${item?.n || ''} (${gradeLabel})`}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        onClick?.(card, rect);
      }}
    >
      <span className="mini-gc-top">
        <span className="mini-gc-grade" style={{ color: gm.color }}>
          {gradeLabel}
        </span>
      </span>
      <span className="mini-gc-art">
        {primary && (
          <img
            src={primary}
            alt={item?.n || ''}
            loading="lazy"
            onError={(e) => {
              if (fallback && e.currentTarget.src !== fallback) {
                e.currentTarget.src = fallback;
              }
            }}
          />
        )}
      </span>
      <span className="mini-gc-name">{item?.n || ''}</span>
      {card?.drawnBy && <span className="mini-gc-id">{card.drawnBy}</span>}
    </button>
  );
}

export function MiniCardCylinderTicker({
  cards = [],
  lang = 'ko',
  cylindrical = false,
  onSelectCard
}) {
  if (!cards || cards.length === 0) return null;

  // Repeat items enough times so the seamless right-to-left infinite loop always fills the cylinder track
  const baseUnit =
    cards.length >= 6
      ? cards
      : Array.from({ length: Math.ceil(6 / cards.length) }, () => cards).flat();
  const durSec = Math.max(16, baseUnit.length * 3.2);

  return (
    <div className={`mini-card-ticker-viewport${cylindrical ? ' is-cylinder' : ''}`}>
      <div
        className="mini-card-ticker-track"
        style={{ '--mc-dur': `${durSec}s` }}
      >
        <div className="mini-card-ticker-group">
          {baseUnit.map((c, idx) => (
            <MiniGachaCard
              key={`a_${c.uid || idx}_${idx}`}
              card={c}
              lang={lang}
              onClick={(cardObj, rect) => onSelectCard?.(cardObj, rect, idx % cards.length)}
            />
          ))}
        </div>
        <div className="mini-card-ticker-group" aria-hidden="true">
          {baseUnit.map((c, idx) => (
            <MiniGachaCard
              key={`b_${c.uid || idx}_${idx}`}
              card={c}
              lang={lang}
              onClick={(cardObj, rect) => onSelectCard?.(cardObj, rect, idx % cards.length)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// Item #2: Upward curved parabolic flight from drawn Gacha card into TopNav mini-card button
export function GachaFlyToNavPortal({ flight, targetRef, onLanded }) {
  const ghostRef = useRef(null);

  useEffect(() => {
    if (!flight || !flight.card || !flight.fromRect) return undefined;
    const targetEl =
      targetRef?.current || document.querySelector('.nav-mini-card-btn');
    if (!targetEl) {
      onLanded?.();
      return undefined;
    }

    const from = flight.fromRect;
    const to = targetEl.getBoundingClientRect();

    const startX = from.left + from.width / 2;
    const startY = from.top + from.height / 2;
    const endX = to.left + to.width / 2;
    const endY = to.top + to.height / 2;

    // Control point arcs noticeably UPWARD so the card sweeps gracefully over the top toward the mini-card slot
    const arcLift = Math.max(110, Math.min(200, Math.hypot(endX - startX, endY - startY) * 0.28));
    const ctrlX = startX + (endX - startX) * 0.36;
    const ctrlY = Math.min(startY, endY) - arcLift;

    const startW = Math.max(120, from.width || 240);
    const endScale = Math.max(0.085, (to.width || 24) / startW);
    const duration = 760;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now) => {
      const rawT = Math.min(1, (now - startTime) / duration);
      // Smooth easeInOutCubic acceleration along the upward curve
      const u = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      const inv = 1 - u;

      const x = inv * inv * startX + 2 * inv * u * ctrlX + u * u * endX;
      const y = inv * inv * startY + 2 * inv * u * ctrlY + u * u * endY;
      const scale = 1 + (endScale - 1) * Math.pow(u, 0.92);
      const tiltZ = Math.sin(u * Math.PI) * (endX >= startX ? 14 : -14);
      const rotY = u * 360;
      const opacity = rawT > 0.88 ? Math.max(0, 1 - (rawT - 0.88) / 0.12) : 1;

      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(4)}) rotateZ(${tiltZ.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`;
        ghostRef.current.style.opacity = opacity.toFixed(3);
      }

      if (rawT < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        onLanded?.();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [flight, targetRef, onLanded]);

  if (!flight || !flight.card || !flight.fromRect) return null;

  const { card, fromRect } = flight;
  const item = card.item;
  const gm = GRADE_META[card.grade] || GRADE_META.rare;
  const { primary, fallback } = getItemIconUrls(item);
  const w = Math.max(140, Math.round(fromRect.width || 240));
  const h = Math.max(198, Math.round(fromRect.height || 340));

  return createPortal(
    <div className="gacha-fly-overlay" aria-hidden="true">
      <div
        ref={ghostRef}
        className={`gacha-fly-card grade-${card.grade}`}
        style={{
          width: `${w}px`,
          height: `${h}px`,
          '--gc': gm.color
        }}
      >
        <div className="gacha-fly-card-inner">
          <div className="gacha-fly-art">
            {primary && (
              <img
                src={primary}
                alt=""
                onError={(e) => {
                  if (fallback && e.currentTarget.src !== fallback) {
                    e.currentTarget.src = fallback;
                  }
                }}
              />
            )}
          </div>
          <div className="gacha-fly-name">{item?.n || ''}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
