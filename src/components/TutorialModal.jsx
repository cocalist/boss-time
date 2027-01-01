import React, { useEffect, useLayoutEffect, useState } from 'react';

const SUB_COMPARE_ROWS = {
  ko: {
    leftTitle: '구독권',
    rightTitle: '서버 추가권 (구독 만료일까지 유지)',
    left: [
      { label: '30일', orig: '', price: '5,000원', badge: '기본' },
      { label: '90일', orig: '15,000원', price: '14,000원', badge: '-1,000원' },
      { label: '180일', orig: '30,000원', price: '25,000원', badge: '-5,000원' },
      { label: '365일', orig: '60,000원', price: '49,000원', badge: '-11,000원' }
    ],
    right: [
      { label: '1개', orig: '', price: '1,000원', badge: '기본' },
      { label: '3개', orig: '3,000원', price: '2,500원', badge: '-500원' },
      { label: '6개', orig: '6,000원', price: '4,500원', badge: '-1,500원' },
      { label: '10개', orig: '10,000원', price: '7,000원', badge: '-3,000원' }
    ]
  },
  en: {
    leftTitle: 'Subscription Plans',
    rightTitle: 'Server Add-on Tickets (Valid until Sub Expiry)',
    left: [
      { label: '30d', orig: '', price: '5,000', badge: 'Base' },
      { label: '90d', orig: '15,000', price: '14,000', badge: '-1,000' },
      { label: '180d', orig: '30,000', price: '25,000', badge: '-5,000' },
      { label: '365d', orig: '60,000', price: '49,000', badge: '-11,000' }
    ],
    right: [
      { label: '1x', orig: '', price: '1,000', badge: 'Base' },
      { label: '3x', orig: '3,000', price: '2,500', badge: '-500' },
      { label: '6x', orig: '6,000', price: '4,500', badge: '-1,500' },
      { label: '10x', orig: '10,000', price: '7,000', badge: '-3,000' }
    ]
  }
};

const TUTORIAL_STEPS = {
  ko: [
    {
      badge: 'WELCOME · 무료 체험 14일',
      menuTitle: 'BOSS TIME',
      subTitle: '무료 체험 14일 및 기본 화면 안내',
      previewTab: 'schedule',
      previewSubTab: 'bosstime',
      headerTargets: [{ selector: '.top-nav', padX: 0, padY: 0 }],
      contentSelectors: [],
      summaryLines: [
        '첫 가입 혜택으로 14일 무료 체험 구독일이 자동 지급되었습니다.',
        '구독 만료 3일 전부터 우측 상단 시계 아래에 남은 시간이 표시됩니다.'
      ],
      bullets: [
        '상단 좌측에서 현재 동시 접속자 수와 접속 현황, 서버별 혈맹·연합 이름을 확인할 수 있습니다.',
        '우측 상단 MIN / MAX 버튼으로 미니 모드와 전체 화면 모드를 즉시 전환할 수 있습니다.',
        '환경설정 메뉴의 튜토리얼 다시 보기 버튼에서 이 안내 화면을 언제든 다시 볼 수 있습니다.'
      ]
    },
    {
      badge: 'STEP 01',
      menuTitle: '스케줄',
      subTitle: '보스 타임 · 캘린더',
      previewTab: 'schedule',
      previewSubTab: 'bosstime',
      headerTargets: [{ selector: '[data-tutorial="nav-schedule"]', padX: 12, padY: 6 }],
      contentSelectors: [
        '.server-bar .subbar-inner',
        '#scheduleList > .boss-card-shell:nth-child(-n+3)'
      ],
      contentPadX: 10,
      contentPadY: 6,
      summaryLines: [
        '보스 타임에서 서버별 보스 등장 시간을 실시간으로 관리하고,',
        '캘린더에서 혈맹·연합의 주요 컨텐츠와 작전 일정을 계획할 수 있습니다.'
      ],
      bullets: [
        '보스 카드에서 컷·멍 클릭 또는 시간 직접입력(Enter)으로 다음 등장 시간을 갱신합니다.',
        '보스 카드 우측에 나타나는 종(무음) · 눈(숨기기) · 톱니바퀴(설정) 버튼으로 알림과 노출을 관리합니다.',
        '서버 선택 팝업에서 미보유 서버를 3초 길게 눌러 추가하고, 보유 서버를 더블클릭하면 첫화면 즐겨찾기로 지정됩니다.',
        '캘린더에서 마스터·아레나 던전, 침공전, 서버·월드·아레나 공성전 등 주요 일정을 타임라인으로 관리할 수 있습니다.'
      ]
    },
    {
      badge: 'STEP 02',
      menuTitle: '정산',
      subTitle: '드랍 아이템 정산 · 입찰 · 황금 주사위',
      previewTab: 'settlement',
      headerTargets: [{ selector: '[data-tutorial="nav-settlement"]', padX: 12, padY: 6 }],
      contentSelectors: [
        '.filter-bar .filter-grid',
        '#settlementList > .settle-card-shell:nth-child(-n+3)'
      ],
      contentPadX: 10,
      contentPadY: 6,
      summaryLines: [
        '보스 카드에 기록한 드랍 아이템은 다음 젠 시 정산 메뉴로 자동 이관됩니다.',
        '실시간 거래소 시세, 혈맹원 입찰, 공정한 주사위 추첨을 지원합니다.'
      ],
      bullets: [
        '참여자/메모 칸은 첫 번째 / 앞의 이름을 참여자로 자동 인식하며, 길어지면 최대 3줄까지 자동 줄바꿈됩니다.',
        '아이템 이미지에 마우스를 올리면 선택한 서버 기준 실시간 시세와 전체 월드의 최근 31일 최저가 추이를 확인할 수 있습니다.',
        '입찰 시 3일 카운트다운 황금 주사위가 발동되며, 동점 최고가 발생 시 1.00/n 정밀 확률로 추첨합니다.'
      ]
    },
    {
      badge: 'STEP 03',
      menuTitle: '가챠',
      subTitle: '오늘의 게임 운세',
      previewTab: 'gacha',
      headerTargets: [
        { selector: '[data-tutorial="nav-gacha"]', padX: 12, padY: 6 },
        { selector: '[data-tutorial="nav-mini-card"]', padX: 8, padY: 6 }
      ],
      contentSelectors: ['.gacha-stage-grid'],
      contentPadX: 14,
      contentPadY: 10,
      summaryLines: [
        '3장의 카드 중 1장을 상하좌우 원하는 방향으로 드래그해 뒤집어 보세요.',
        '전설(+3일), 신화(+7일), 유일(+6개월) 카드를 뽑으면 무료 구독일이 적립됩니다.'
      ],
      bullets: [
        '상단 미니 카드를 클릭하면 이전에 뽑은 카드를 언제든 다시 볼 수 있습니다.',
        '1% 행운 자리가 발동되면 카드 3장 배경에 황금빛 효과가 나타납니다.',
        '1% 행운 자리에서 유일 카드를 뽑아보세요!'
      ],
      highlightLastBullet: true
    },
    {
      badge: 'STEP 04',
      menuTitle: '구독',
      subTitle: '구독권 · 서버 추가권 결제',
      previewTab: 'schedule',
      previewSubTab: 'bosstime',
      headerTargets: [{ selector: '[data-tutorial="nav-clock"]', padX: 12, padY: 8 }],
      contentSelectors: [],
      isSubscriptionStep: true,
      summaryLines: [
        '우측 상단 시계에 마우스를 올리면 구독 정보 팝업이 열립니다.',
        '기간과 수량이 높을수록 더 큰 할인 혜택으로 가성비 좋게 이용할 수 있습니다.'
      ],
      bullets: [
        '체험판 기간, 구독 중, 기간 만료 뒤에도 구독권을 구매하면 언제든 다시 이용할 수 있습니다.',
        '구독권·서버 추가권은 참여한 모든 계정에서 결제 가능하며, 초대 링크 가입 계정은 추가 결제가 필요 없습니다.',
        '구독 만료 후 3개월이 지나면 개인정보와 보스 타임에 입력·수정한 모든 데이터가 복구할 수 없이 삭제됩니다.'
      ],
      cautionLastBullet: true
    }
  ],
  en: [
    {
      badge: 'WELCOME · 14-Day Free Trial',
      menuTitle: 'BOSS TIME',
      subTitle: '14-Day Free Trial & Quick Overview',
      previewTab: 'schedule',
      previewSubTab: 'bosstime',
      headerTargets: [{ selector: '.top-nav', padX: 0, padY: 0 }],
      contentSelectors: [],
      summaryLines: [
        'Your account automatically receives a 14-day free trial subscription.',
        'When 3 days or less remain, the remaining time appears directly beneath the top-right clock.'
      ],
      bullets: [
        'Check online clan members and per-server clan/alliance names at the top left.',
        'Toggle MIN / MAX modes at the top right and reopen this tutorial anytime in Settings.'
      ]
    },
    {
      badge: 'STEP 01',
      menuTitle: 'Schedule',
      subTitle: 'Boss Time · Calendar',
      previewTab: 'schedule',
      previewSubTab: 'bosstime',
      headerTargets: [{ selector: '[data-tutorial="nav-schedule"]', padX: 12, padY: 6 }],
      contentSelectors: [
        '.server-bar .subbar-inner',
        '#scheduleList > .boss-card-shell:nth-child(-n+3)'
      ],
      contentPadX: 10,
      contentPadY: 6,
      summaryLines: [
        'Track per-server boss respawns in Boss Time,',
        'and plan Master/Arena dungeons, Invasions, and Sieges in Calendar.'
      ],
      bullets: [
        'Use Cut, Miss, or Direct Time (Enter) on boss cards to update next spawn times.',
        'Use the Bell (mute), Eye (hide), and Gear (settings) icons on the right side of each boss card.',
        'Hold an unowned server number for 3s to add; double-click an owned server to set it as startup favorite.'
      ]
    },
    {
      badge: 'STEP 02',
      menuTitle: 'Settlement',
      subTitle: 'Drop Settlement · Bidding · Golden Dice',
      previewTab: 'settlement',
      headerTargets: [{ selector: '[data-tutorial="nav-settlement"]', padX: 12, padY: 6 }],
      contentSelectors: [
        '.filter-bar .filter-grid',
        '#settlementList > .settle-card-shell:nth-child(-n+3)'
      ],
      contentPadX: 10,
      contentPadY: 6,
      summaryLines: [
        'Drops recorded on boss cards automatically move to Settlement on the next respawn.',
        'Includes live market prices, clan bidding, and fair dice draws.'
      ],
      bullets: [
        'Names before the first / are parsed as participants and wrap up to 3 lines.',
        'Hover an item icon to view selected-server live prices and the 31-day all-worlds lowest price trend.',
        'Bidding activates a 3-day golden dice tie-breaker with exact 1.00/n probability.'
      ]
    },
    {
      badge: 'STEP 03',
      menuTitle: 'Gacha',
      subTitle: "Today's Game Fortune",
      previewTab: 'gacha',
      headerTargets: [
        { selector: '[data-tutorial="nav-gacha"]', padX: 12, padY: 6 },
        { selector: '[data-tutorial="nav-mini-card"]', padX: 8, padY: 6 }
      ],
      contentSelectors: ['.gacha-stage-grid'],
      contentPadX: 14,
      contentPadY: 10,
      summaryLines: [
        'Drag 1 of the 3 cards in any direction to flip and reveal it.',
        'Drawing Legend (+3d), Mythic (+7d), or Unique (+6mo) awards free subscription days.'
      ],
      bullets: [
        'Click the top miniature card anytime to browse previously drawn cards.',
        'When the 1% lucky slot activates, a golden glow illuminates the 3-card stage.',
        'Try pulling a Unique card from the 1% Lucky Slot!'
      ],
      highlightLastBullet: true
    },
    {
      badge: 'STEP 04',
      menuTitle: 'Subscription',
      subTitle: 'Subscription Plans · Server Add-on Tickets',
      previewTab: 'schedule',
      previewSubTab: 'bosstime',
      headerTargets: [{ selector: '[data-tutorial="nav-clock"]', padX: 12, padY: 8 }],
      contentSelectors: [],
      isSubscriptionStep: true,
      summaryLines: [
        'Hover the top-right clock to open the subscription popup.',
        'Longer plans and larger bundles give higher savings.'
      ],
      bullets: [
        'You can purchase during the free trial, while subscribed, or even after expiry to resume; invite-link accounts need no extra payment.',
        'Any participating account can purchase subscription plans or server add-on tickets.',
        '3 months after subscription expiry, all account profile info and entered/edited Boss Time data are permanently deleted and cannot be recovered.'
      ],
      cautionLastBullet: true
    }
  ]
};

function addHorizontalGapPanes(panes, prefix, holes, bandTop, bandBottom, vw) {
  const bandH = bandBottom - bandTop;
  if (bandH <= 0) return;

  const sorted = [...holes].sort((a, b) => a.left - b.left);
  const merged = [];
  for (const h of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && h.left <= prev.right + 2) {
      prev.right = Math.max(prev.right, h.right);
    } else {
      merged.push({ left: h.left, right: h.right });
    }
  }

  let cursorX = 0;
  merged.forEach((h, idx) => {
    if (h.left > cursorX) {
      panes.push({
        key: `${prefix}-${idx}`,
        style: {
          top: `${bandTop}px`,
          left: `${cursorX}px`,
          width: `${h.left - cursorX}px`,
          height: `${bandH}px`
        }
      });
    }
    cursorX = Math.max(cursorX, h.right);
  });

  if (cursorX < vw) {
    panes.push({
      key: `${prefix}-end`,
      style: {
        top: `${bandTop}px`,
        left: `${cursorX}px`,
        right: 0,
        height: `${bandH}px`
      }
    });
  }
}

// Non-overlapping blur curtains around Header target(s) + optional Content cutout (no border on content)
function computeMultiBandBlurPanes(headerRects, contentRect, vw, vh) {
  const hasHeader = Array.isArray(headerRects) && headerRects.length > 0;
  const hasContent = Boolean(contentRect && contentRect.width > 4 && contentRect.height > 4);

  if (!hasHeader && !hasContent) {
    return [{ key: 'full', style: { inset: 0 } }];
  }

  const panes = [];

  if (hasHeader && !hasContent) {
    const aTop = Math.min(...headerRects.map((r) => r.top));
    const aBottom = Math.max(...headerRects.map((r) => r.bottom));
    if (aTop > 0) panes.push({ key: 'top', style: { top: 0, left: 0, right: 0, height: `${aTop}px` } });
    addHorizontalGapPanes(panes, 'ha', headerRects, aTop, aBottom, vw);
    if (aBottom < vh) {
      panes.push({ key: 'bottom', style: { top: `${aBottom}px`, left: 0, right: 0, bottom: 0 } });
    }
    return panes;
  }

  if (!hasHeader && hasContent) {
    if (contentRect.top > 0) {
      panes.push({ key: 'top', style: { top: 0, left: 0, right: 0, height: `${contentRect.top}px` } });
    }
    addHorizontalGapPanes(panes, 'hb', [contentRect], contentRect.top, contentRect.bottom, vw);
    if (contentRect.bottom < vh) {
      panes.push({ key: 'bottom', style: { top: `${contentRect.bottom}px`, left: 0, right: 0, bottom: 0 } });
    }
    return panes;
  }

  const aTop = Math.min(...headerRects.map((r) => r.top));
  let aBottom = Math.max(...headerRects.map((r) => r.bottom));
  const bTop = contentRect.top;
  const bBottom = contentRect.bottom;

  if (bTop < aBottom) {
    aBottom = Math.max(aTop, bTop);
  }

  if (aTop > 0) {
    panes.push({ key: 'top', style: { top: 0, left: 0, right: 0, height: `${aTop}px` } });
  }
  addHorizontalGapPanes(panes, 'ha', headerRects, aTop, aBottom, vw);

  if (bTop > aBottom) {
    panes.push({
      key: 'between',
      style: { top: `${aBottom}px`, left: 0, right: 0, height: `${bTop - aBottom}px` }
    });
  }

  addHorizontalGapPanes(panes, 'hb', [contentRect], bTop, bBottom, vw);

  if (bBottom < vh) {
    panes.push({ key: 'bottom', style: { top: `${bBottom}px`, left: 0, right: 0, bottom: 0 } });
  }

  return panes;
}

export default function TutorialModal({
  open,
  lang = 'ko',
  onStepChange,
  onStepTabChange,
  onClose,
  onDontShowAgain
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [spotState, setSpotState] = useState({
    headerRects: [],
    contentRect: null,
    vw: 1280,
    vh: 800
  });
  const steps = TUTORIAL_STEPS[lang] || TUTORIAL_STEPS.ko;
  const cur = steps[stepIdx] || steps[0];
  const subTable = SUB_COMPARE_ROWS[lang] || SUB_COMPARE_ROWS.ko;

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    onStepChange?.(stepIdx);
    if (cur?.previewTab) {
      onStepTabChange?.(cur.previewTab, cur.previewSubTab || 'bosstime', stepIdx);
    }
  }, [open, stepIdx, cur, onStepChange, onStepTabChange]);

  // Measure target buttons & unblurred content zones synchronously after paint (zero intermediate blank flicker)
  useLayoutEffect(() => {
    if (!open) return undefined;

    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const headerRects = [];

      for (const spec of cur?.headerTargets || []) {
        const el = document.querySelector(spec.selector);
        if (!el || el.classList.contains('is-crowded-out')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const padX = spec.padX ?? 10;
        const padY = spec.padY ?? 6;
        const left = Math.max(0, Math.round(r.left - padX));
        const top = Math.max(0, Math.round(r.top - padY));
        const right = Math.min(vw, Math.round(r.right + padX));
        const bottom = Math.min(vh, Math.round(r.bottom + padY));
        if (right <= left || bottom <= top) continue;
        headerRects.push({
          key: spec.selector,
          left,
          top,
          right,
          bottom,
          width: right - left,
          height: bottom - top,
          isFullBar: spec.selector === '.top-nav'
        });
      }

      let contentRect = null;
      if (Array.isArray(cur?.contentSelectors) && cur.contentSelectors.length > 0) {
        let minL = Infinity;
        let minT = Infinity;
        let maxR = -Infinity;
        let maxB = -Infinity;
        for (const sel of cur.contentSelectors) {
          const nodes = document.querySelectorAll(sel);
          nodes.forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) return;
            minL = Math.min(minL, r.left);
            minT = Math.min(minT, r.top);
            maxR = Math.max(maxR, r.right);
            maxB = Math.max(maxB, r.bottom);
          });
        }
        if (Number.isFinite(minL) && maxR > minL && maxB > minT) {
          const padX = cur.contentPadX ?? 10;
          const padY = cur.contentPadY ?? 6;
          const navEl = document.querySelector('.top-nav');
          const navBottom = navEl ? Math.round(navEl.getBoundingClientRect().bottom) : 54;
          const left = Math.max(0, Math.round(minL - padX));
          const top = Math.max(navBottom, Math.round(minT - padY));
          const right = Math.min(vw, Math.round(maxR + padX));
          const bottom = Math.min(vh - 20, Math.round(maxB + padY));
          if (right > left && bottom > top) {
            contentRect = {
              key: 'content-block',
              left,
              top,
              right,
              bottom,
              width: right - left,
              height: bottom - top
            };
          }
        }
      }

      setSpotState((prev) => {
        const sameHeader =
          prev.headerRects.length === headerRects.length &&
          prev.headerRects.every(
            (p, i) =>
              p.left === headerRects[i].left &&
              p.top === headerRects[i].top &&
              p.width === headerRects[i].width &&
              p.height === headerRects[i].height
          );
        const sameContent =
          (!prev.contentRect && !contentRect) ||
          (prev.contentRect &&
            contentRect &&
            prev.contentRect.left === contentRect.left &&
            prev.contentRect.top === contentRect.top &&
            prev.contentRect.width === contentRect.width &&
            prev.contentRect.height === contentRect.height);
        if (sameHeader && sameContent && prev.vw === vw && prev.vh === vh) return prev;
        return { headerRects, contentRect, vw, vh };
      });
    };

    const raf1 = requestAnimationFrame(() => {
      measure();
      requestAnimationFrame(measure);
    });
    const t1 = setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf1);
      clearTimeout(t1);
      window.removeEventListener('resize', measure);
    };
  }, [open, stepIdx, cur]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.(false);
      if (e.key === 'ArrowRight') setStepIdx((p) => Math.min(steps.length - 1, p + 1));
      if (e.key === 'ArrowLeft') setStepIdx((p) => Math.max(0, p - 1));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose, steps.length]);

  if (!open) return null;

  const blurPanes = computeMultiBandBlurPanes(
    spotState.headerRects,
    spotState.contentRect,
    spotState.vw,
    spotState.vh
  );

  return (
    <div className="tutorial-layer">
      {/* Non-overlapping blur panes keep header menus AND content zones 100% unblurred */}
      {blurPanes.map((pane) => (
        <div
          key={pane.key}
          className="tutorial-blur-pane"
          style={pane.style}
          onClick={() => onClose?.(false)}
        />
      ))}

      {/* Spotlight border ONLY on the highlighted menu button (zero border on inner content zone) */}
      {spotState.headerRects.map((r) => (
        <div
          key={r.key}
          className={`tutorial-spotlight-ring${r.isFullBar ? ' is-full-bar' : ''}`}
          style={{
            top: `${r.top}px`,
            left: `${r.left}px`,
            width: `${r.width}px`,
            height: `${r.height}px`
          }}
          aria-hidden="true"
        />
      ))}

      {/* Unified fixed-size, fixed-position (lower 1/3) glass modal — zero jump & zero flicker between steps */}
      <div
        className="modal-glass tutorial-modal-glass"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tutorial-top-row">
          <span className="tutorial-step-badge">{cur.badge}</span>
          <div className="tutorial-dots" aria-label="튜토리얼 단계">
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`tutorial-dot${i === stepIdx ? ' active' : ''}`}
                aria-label={`Step ${i + 1}`}
                onClick={() => setStepIdx(i)}
              />
            ))}
          </div>
        </div>

        <div className="tutorial-heading-block">
          <h2 className="tutorial-menu-title">{cur.menuTitle}</h2>
          <p className="tutorial-subtitle">{cur.subTitle}</p>
        </div>

        <div className="tutorial-body">
          <div className="tutorial-summary">
            {cur.summaryLines.map((line, i) => (
              <p key={i} className="tutorial-summary-line">
                {line}
              </p>
            ))}
          </div>

          {cur.isSubscriptionStep && (
            <div className="tutorial-sub-compare">
              <div className="tutorial-sub-col">
                <div className="tutorial-sub-col-head">{subTable.leftTitle}</div>
                {subTable.left.map((row) => (
                  <div key={row.label} className="tutorial-sub-row tabular">
                    <span className="tsr-label">{row.label}</span>
                    <span className="tsr-prices">
                      {row.orig && <span className="tsr-orig">{row.orig}</span>}
                      <span className="tsr-price">{row.price}</span>
                    </span>
                    <span className={`tsr-badge${row.orig ? ' is-save' : ''}`}>{row.badge}</span>
                  </div>
                ))}
              </div>
              <div className="tutorial-sub-col">
                <div className="tutorial-sub-col-head">{subTable.rightTitle}</div>
                {subTable.right.map((row) => (
                  <div key={row.label} className="tutorial-sub-row tabular">
                    <span className="tsr-label">{row.label}</span>
                    <span className="tsr-prices">
                      {row.orig && <span className="tsr-orig">{row.orig}</span>}
                      <span className="tsr-price">{row.price}</span>
                    </span>
                    <span className={`tsr-badge${row.orig ? ' is-save' : ''}`}>{row.badge}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <ul className="tutorial-list">
            {cur.bullets.map((line, i) => {
              const isLast = i === cur.bullets.length - 1;
              const cls =
                cur.highlightLastBullet && isLast
                  ? 'is-dopamine-hook'
                  : cur.cautionLastBullet && isLast
                    ? 'is-caution-note'
                    : undefined;
              return (
                <li key={i} className={cls}>
                  {line}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="tutorial-footer">
          <div className="tutorial-nav-btns">
            <button
              type="button"
              className="btn"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((p) => Math.max(0, p - 1))}
            >
              {lang === 'en' ? 'Prev' : '이전'}
            </button>
            {stepIdx < steps.length - 1 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStepIdx((p) => Math.min(steps.length - 1, p + 1))}
              >
                {lang === 'en' ? 'Next' : '다음'}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => onClose?.(true)}>
                {lang === 'en' ? 'Start' : '시작하기'}
              </button>
            )}
          </div>

          <button
            type="button"
            className="btn tutorial-dismiss-btn"
            onClick={onDontShowAgain}
          >
            {lang === 'en' ? "Don't show again" : '다시 보이지 않게 하기'}
          </button>
        </div>
      </div>
    </div>
  );
}
