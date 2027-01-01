import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/translations';
import { formatRemain, getMsUntilNextGachaReset } from '../utils/time';
import {
  HoloPokemonCard,
  MiniCardCylinderTicker,
  generateTutorialDemoCards,
  resolveCardForDirection
} from './GachaCardCore';

export default function GachaView({
  lang = 'ko',
  nowMs = Date.now(),
  selectedServer = null,
  round,
  history = [],
  subscriptionBonusDays = 0,
  tutorialDemoActive = false,
  onPickCard,
  onLaunchMiniFly,
  onResetTest,
  onOpenShowcase
}) {
  const t = useT(lang);
  const [justRevealedSlot, setJustRevealedSlot] = useState(null);
  const [bannerPhase, setBannerPhase] = useState('hidden'); // 'hidden' | 'in' | 'out'
  const [demoState, setDemoState] = useState(null); // { cards, pickedSlot, revealAll, justRevealedSlot }
  const burstTimerRef = useRef(null);
  const flyLaunchTimerRef = useRef(null);
  const bannerInTimerRef = useRef(null);
  const bannerOutTimerRef = useRef(null);
  const bannerHideTimerRef = useRef(null);

  // Tutorial Step 3 live 2-second repeating random card draw demo (does not affect real user draw!)
  useEffect(() => {
    if (!tutorialDemoActive) {
      setDemoState(null);
      return undefined;
    }

    let cycle = 0;
    let flipTimer = null;
    let revealOthersTimer = null;
    const dirs = ['right', 'left', 'up', 'down'];

    const runCycle = () => {
      clearTimeout(flipTimer);
      clearTimeout(revealOthersTimer);
      const demoCards = generateTutorialDemoCards(cycle);
      const pickSlot = Math.floor(Math.random() * 3);
      const dir = dirs[Math.floor(Math.random() * dirs.length)];
      cycle += 1;

      setDemoState({
        cards: demoCards,
        pickedSlot: null,
        revealAll: false,
        justRevealedSlot: null
      });

      flipTimer = setTimeout(() => {
        const updated = demoCards.map((c, idx) =>
          idx === pickSlot ? { ...c, flipDir: dir } : c
        );
        setDemoState({
          cards: updated,
          pickedSlot: pickSlot,
          revealAll: false,
          justRevealedSlot: pickSlot
        });
        revealOthersTimer = setTimeout(() => {
          setDemoState((prev) => (prev ? { ...prev, revealAll: true } : prev));
        }, 620);
      }, 220);
    };

    runCycle();
    const intervalId = setInterval(runCycle, 2000);
    return () => {
      clearInterval(intervalId);
      clearTimeout(flipTimer);
      clearTimeout(revealOthersTimer);
      setDemoState(null);
    };
  }, [tutorialDemoActive]);

  const clearBannerTimers = () => {
    clearTimeout(bannerInTimerRef.current);
    clearTimeout(bannerOutTimerRef.current);
    clearTimeout(bannerHideTimerRef.current);
  };

  useEffect(
    () => () => {
      clearTimeout(burstTimerRef.current);
      clearTimeout(flyLaunchTimerRef.current);
      clearBannerTimers();
    },
    []
  );

  // Reset burst, flight & reward banner ONLY when returning to unpicked state (daily 5AM reset or test reset)
  useEffect(() => {
    if (round?.pickedSlot === null) {
      setJustRevealedSlot(null);
      clearTimeout(flyLaunchTimerRef.current);
      clearBannerTimers();
      setBannerPhase('hidden');
    }
  }, [round?.cycleKey, round?.pickedSlot]);

  const handleRevealSlot = (slotIdx, cardRect, flipDir = 'right') => {
    if (tutorialDemoActive || round?.pickedSlot !== null) return;
    const rawCard = round?.cards?.[slotIdx];
    const picked = resolveCardForDirection(rawCard, flipDir);
    const grade = picked?.grade;
    // Heroic: 1x 360 spin (840ms), Legend: 2x 360 spin (1040ms), Mythic & Unique: 3x 360 spin (1220ms)
    const flipDurationMs =
      grade === 'unique' || grade === 'mythic'
        ? 1220
        : grade === 'legend'
          ? 1040
          : grade === 'heroic'
            ? 840
            : 680;

    setJustRevealedSlot(slotIdx);
    onPickCard?.(slotIdx, flipDir);
    clearTimeout(burstTimerRef.current);
    burstTimerRef.current = setTimeout(() => {
      setJustRevealedSlot(null);
    }, flipDurationMs + 100);

    // Launch upward curved flight to TopNav miniature card right after reveal spin lands
    clearTimeout(flyLaunchTimerRef.current);
    if (picked && cardRect) {
      const snapRect = {
        left: cardRect.left,
        top: cardRect.top,
        width: cardRect.width,
        height: cardRect.height
      };
      flyLaunchTimerRef.current = setTimeout(() => {
        onLaunchMiniFly?.(picked, snapRect);
      }, flipDurationMs + 220);
    }

    // Show subscription reward banner with fade-in -> fade-out ONLY AFTER card flip finishes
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

  const isDemo = Boolean(tutorialDemoActive && demoState);
  const cards = isDemo ? demoState.cards : round?.cards || [];
  const pickedSlot = isDemo ? demoState.pickedSlot : round?.pickedSlot ?? null;
  const revealAll = isDemo ? Boolean(demoState.revealAll) : Boolean(round?.revealAll);
  const activeJustRevealed = isDemo ? demoState.justRevealedSlot : justRevealedSlot;
  const lastRewardBanner = isDemo ? null : round?.lastRewardBanner || null;
  const resetCountdown = `(-${formatRemain(getMsUntilNextGachaReset(nowMs))})`;
  const hasLuckySeatRound = cards.some((c) => c?.isLuckySeat);
  const isUniqueDrawn = Boolean(pickedSlot !== null && cards[pickedSlot]?.grade === 'unique');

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

      <div className="gacha-stage-wrap">
        {lastRewardBanner && bannerPhase !== 'hidden' && (
          <div
            className={`gacha-reward-banner grade-${lastRewardBanner.grade} phase-${bannerPhase}`}
          >
            <span className="gacha-reward-tag">{t.gachaRewardGranted}</span>
            <span className="gacha-reward-name">{lastRewardBanner.itemName}</span>
            <span className="gacha-reward-days">{lastRewardBanner.rewardLabel}</span>
          </div>
        )}

        <div
          className={`gacha-stage-grid${hasLuckySeatRound ? ' has-lucky-gold-bg' : ''}${isUniqueDrawn ? ' has-unique-double-gold' : ''}`}
        >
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
                interactiveDrag={!isDemo && pickedSlot === null}
                justRevealed={activeJustRevealed === idx}
                lang={lang}
                selectedServer={selectedServer}
                onReveal={(rect, dir) => handleRevealSlot(idx, rect, dir)}
              />
            );
          })}
        </div>
      </div>

      {/* Always keep .gacha-controls space reserved so the bottom mini-card ticker never shifts upward */}
      <div className={`gacha-controls${pickedSlot !== null ? ' is-hidden' : ''}`}>
        <span className="gacha-prompt">{t.gachaPickPrompt}</span>
      </div>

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
