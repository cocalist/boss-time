import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/translations';
import { formatRemain, getMsUntilNextGachaReset } from '../utils/time';
import { HoloPokemonCard, MiniCardCylinderTicker } from './GachaCardCore';

export default function GachaView({
  lang = 'ko',
  nowMs = Date.now(),
  selectedServer = null,
  round,
  history = [],
  subscriptionBonusDays = 0,
  onPickCard,
  onResetTest,
  onOpenShowcase
}) {
  const t = useT(lang);
  const [justRevealedSlot, setJustRevealedSlot] = useState(null);
  const [bannerPhase, setBannerPhase] = useState('hidden'); // 'hidden' | 'in' | 'out'
  const burstTimerRef = useRef(null);
  const bannerInTimerRef = useRef(null);
  const bannerOutTimerRef = useRef(null);
  const bannerHideTimerRef = useRef(null);

  const clearBannerTimers = () => {
    clearTimeout(bannerInTimerRef.current);
    clearTimeout(bannerOutTimerRef.current);
    clearTimeout(bannerHideTimerRef.current);
  };

  useEffect(
    () => () => {
      clearTimeout(burstTimerRef.current);
      clearBannerTimers();
    },
    []
  );

  // Reset burst & reward banner when daily cycle or test reset runs
  useEffect(() => {
    setJustRevealedSlot(null);
    if (round?.pickedSlot === null) {
      clearBannerTimers();
      setBannerPhase('hidden');
    }
  }, [round?.cycleKey, round?.pickedSlot]);

  const handleRevealSlot = (slotIdx) => {
    if (round?.pickedSlot !== null) return;
    const picked = round?.cards?.[slotIdx];
    const grade = picked?.grade;
    const flipDurationMs =
      grade === 'unique'
        ? 1300
        : grade === 'mythic'
          ? 1160
          : grade === 'legend'
            ? 960
            : 680;

    setJustRevealedSlot(slotIdx);
    onPickCard?.(slotIdx);
    clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => {
      setJustRevealedSlot(null);
    }, flipDurationMs + 100);

    // Item #6: Show subscription reward banner with fade-in -> fade-out ONLY AFTER card flip finishes
    clearBannerTimers();
    setBannerPhase('hidden');
    if (picked?.reward) {
      bannerInTimerRef.current = setTimeout(() => {
        setBannerPhase('in');
        bannerOutTimerRef.current = setTimeout(() => {
          setBannerPhase('out');
          bannerHideTimerRef.current = setTimeout(() => {
            setBannerPhase('hidden');
          }, 560);
        }, 3600);
      }, flipDurationMs);
    }
  };

  const probLegend = useMemo(
    () => ({
      normal:
        lang === 'en'
          ? 'Uncommon 45% · Rare 30% · Heroic 15% · Legend 7% · Mythic 3%'
          : '고급 45% · 희귀 30% · 영웅 15% · 전설 7% · 신화 3%',
      lucky:
        lang === 'en'
          ? 'Uncommon 35% · Rare 27% · Heroic 20% · Legend 12% · Mythic 5% · Unique 1%'
          : '고급 35% · 희귀 27% · 영웅 20% · 전설 12% · 신화 5% · 유일 1%'
    }),
    [lang]
  );

  const cards = round?.cards || [];
  const pickedSlot = round?.pickedSlot ?? null;
  const revealAll = Boolean(round?.revealAll);
  const lastRewardBanner = round?.lastRewardBanner || null;
  const resetCountdown = `(-${formatRemain(getMsUntilNextGachaReset(nowMs))})`;

  return (
    <div className="content-wrap gacha-wrap">
      <div className="gacha-header-bar">
        <div className="gacha-header-top">
          <div className="gacha-title-col">
            <h2 className="gacha-title">{t.gachaTitle}</h2>
            <p className="gacha-sub">
              {pickedSlot !== null ? (
                <>
                  <span>{t.gachaTodayDrawn}</span>{' '}
                  <span className="gacha-reset-countdown tabular">{resetCountdown}</span>
                </>
              ) : (
                t.gachaSubtitle
              )}
            </p>
          </div>

          <div className="gacha-header-actions">
            <div className="gacha-bonus-box">
              <span className="gacha-bonus-label">{t.gachaSubBonus}</span>
              <span className="gacha-bonus-val tabular">
                +{subscriptionBonusDays} {t.gachaDaysUnit}
              </span>
            </div>
            <button
              type="button"
              className="btn gacha-test-reset-btn"
              title={lang === 'en' ? 'Reset card draw (Test)' : '카드 뽑기 테스트 초기화'}
              onClick={onResetTest}
            >
              {t.reset}
            </button>
          </div>
        </div>

        {/* All 3 probability & reward rows unified inside the header layer with desaturated tone */}
        <div className="gacha-prob-inline">
          <div className="gacha-prob-row">
            <span className="gacha-prob-k">{t.gachaProbNormal}</span>
            <span className="gacha-prob-v tabular">{probLegend.normal}</span>
          </div>
          <div className="gacha-prob-row is-lucky">
            <span className="gacha-prob-k">{t.gachaProbLucky}</span>
            <span className="gacha-prob-v tabular">{probLegend.lucky}</span>
          </div>
          <div className="gacha-prob-row">
            <span className="gacha-prob-k">{t.gachaRewards}</span>
          </div>
        </div>
      </div>

      {lastRewardBanner && bannerPhase !== 'hidden' && (
        <div
          className={`gacha-reward-banner grade-${lastRewardBanner.grade} phase-${bannerPhase}`}
        >
          <span className="gacha-reward-tag">{t.gachaRewardGranted}</span>
          <span className="gacha-reward-name">{lastRewardBanner.itemName}</span>
          <span className="gacha-reward-days">{lastRewardBanner.rewardLabel}</span>
        </div>
      )}

      <div className="gacha-stage-grid">
        {cards.map((card, idx) => {
          const isPicked = pickedSlot === idx;
          const isFlipped = isPicked || revealAll;
          const isDimmed = pickedSlot !== null && !isPicked;
          return (
            <HoloPokemonCard
              key={card.uid || `${round?.cycleKey}_${idx}`}
              card={card}
              flipped={isFlipped}
              selected={isPicked}
              dimmed={isDimmed}
              interactiveDrag={pickedSlot === null}
              justRevealed={justRevealedSlot === idx}
              lang={lang}
              selectedServer={selectedServer}
              onReveal={() => handleRevealSlot(idx)}
            />
          );
        })}
      </div>

      {pickedSlot === null && (
        <div className="gacha-controls">
          <span className="gacha-prompt">{t.gachaPickPrompt}</span>
        </div>
      )}

      {/* Item #5: 1/4-size previously drawn cards scrolling infinitely right-to-left */}
      {history.length > 0 && (
        <div className="gacha-history-ticker-box">
          <MiniCardCylinderTicker
            cards={history}
            lang={lang}
            cylindrical={false}
            onSelectCard={(cardObj, rect) => onOpenShowcase?.(cardObj, rect)}
          />
        </div>
      )}
    </div>
  );
}
