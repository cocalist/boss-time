import React, { useEffect, useRef, useState } from 'react';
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

export function generateThreeGachaCards() {
  const luckyTriggered = Math.random() < 0.01;
  const luckySeatIdx = luckyTriggered ? Math.floor(Math.random() * 3) : -1;

  const seatOrder = [0, 1, 2];
  for (let i = seatOrder.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [seatOrder[i], seatOrder[j]] = [seatOrder[j], seatOrder[i]];
  }

  return seatOrder.map((seatPos, slotIdx) => {
    const isLuckySeat = seatPos === luckySeatIdx;
    const grade = rollFromTable(isLuckySeat ? LUCKY_1PCT_TABLE : NORMAL_TABLE);
    const pool = EQUIP_POOLS[grade] || EQUIP_POOLS.rare;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return {
      uid: `gc_${Date.now()}_${slotIdx}_${Math.random().toString(36).slice(2, 6)}`,
      slotIdx,
      isLuckySeat,
      grade,
      item: picked,
      reward: REWARD_MAP[grade] || null,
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
  const [dragState, setDragState] = useState(null); // { dx, dy, progress }
  const [livePrice, setLivePrice] = useState(null);

  const item = card?.item;
  const gm = GRADE_META[card?.grade] || GRADE_META.rare;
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

  // Items #2 & #3: Omnidirectional (up/down/left/right) drag-to-flip reveal.
  // Visual rotation maps progress 0..1 -> 0..90deg (half-flip), and triggers reveal
  // immediately at 95% (5% BEFORE half-flip) so the card never snaps back after passing halfway.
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

    setDragState({ dx: 0, dy: 0, rotX: 0, rotY: 0, progress: 0 });

    const onMove = (ev) => {
      if (triggered) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / halfFlipDist;
      latestRatio = ratio;

      if (ratio >= triggerRatio) {
        triggered = true;
        cleanup();
        setDragState(null);
        onReveal?.();
        return;
      }

      const clamped = Math.min(triggerRatio, ratio);
      const horizDominant = Math.abs(dx) >= Math.abs(dy);
      const dirSign = horizDominant ? (dx >= 0 ? 1 : -1) : dy <= 0 ? 1 : -1;
      const rotY = dirSign * clamped * 90;
      const rotX = (-dy / Math.max(1, dist)) * clamped * (horizDominant ? 14 : 26);

      setDragState({
        dx: dx * 0.34,
        dy: dy * 0.34,
        rotX,
        rotY,
        progress: clamped
      });
    };

    const onUp = () => {
      cleanup();
      if (!triggered) {
        if (latestRatio >= triggerRatio) {
          triggered = true;
          setDragState(null);
          onReveal?.();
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
    if (dragState) return;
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
    if (dragState) return;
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

  const mergedStyle = dragState
    ? {
        ...tiltStyle,
        '--drag-x': `${dragState.dx.toFixed(1)}px`,
        '--drag-y': `${dragState.dy.toFixed(1)}px`,
        '--drag-rot-y': `${dragState.rotY.toFixed(1)}deg`,
        '--drag-rot-x': `${dragState.rotX.toFixed(1)}deg`,
        '--drag-p': dragState.progress.toFixed(3)
      }
    : tiltStyle;

  const isSpecialBurst =
    justRevealed &&
    (card?.grade === 'legend' || card?.grade === 'mythic' || card?.grade === 'unique');

  return (
    <div
      ref={cardRef}
      className={`gacha-card-stage${flipped ? ' flipped' : ''}${selected ? ' selected' : ''}${dimmed ? ' dimmed' : ''}${dragState ? ' is-dragging' : ''}${isSpecialBurst ? ` reveal-burst burst-${card.grade}` : ''}`}
      data-grade={card?.grade}
      style={mergedStyle}
      onPointerDown={handlePointerDown}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className="poke-cast-shadow" aria-hidden="true" />
      {isSpecialBurst && <span className={`gacha-burst-ring burst-${card.grade}`} aria-hidden="true" />}

      <div className="gacha-card-3d">
        {/* CARD BACK */}
        <div className="gacha-face gacha-back">
          <div className="gacha-back-frame">
            <div className="gacha-back-ring" />
            <div className="gacha-back-emblem">
              <span className="gacha-back-brand">BOSS TIME</span>
              <span className="gacha-back-sub">LUCKY CARD</span>
              <span className="gacha-back-num tabular">0{(card?.slotIdx ?? 0) + 1}</span>
              {interactiveDrag && !flipped && (
                <span className="gacha-drag-hint">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="9 5 12 2 15 5" />
                    <polyline points="9 19 12 22 15 19" />
                    <polyline points="5 9 2 12 5 15" />
                    <polyline points="19 9 22 12 19 15" />
                  </svg>
                </span>
              )}
            </div>
          </div>
          <div className="poke-glare" aria-hidden="true" />
        </div>

        {/* CARD FRONT (Pokemon TCG Style Equipment Card) */}
        <div className={`gacha-face gacha-front grade-${card?.grade}`}>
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
              {card?.reward ? (
                <span className="poke-reward-pill">
                  {lang === 'en' ? card.reward.labelEn : card.reward.labelKo}
                </span>
              ) : (
                <span className="poke-serial tabular">#{card?.serial || '0000'}</span>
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
