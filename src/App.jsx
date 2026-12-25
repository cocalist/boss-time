import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BossSettingsModal from './components/BossSettingsModal';
import GoogleSheetsBackdrop from './components/GoogleSheetsBackdrop';
import PresenceTicker from './components/PresenceTicker';
import ScheduleView, { ServerOpenBar } from './components/ScheduleView';
import SettlementView, { SettlementDock, SettlementFilterBar } from './components/SettlementView';
import SettingsView from './components/SettingsView';
import ToastStack from './components/ToastStack';
import { createInitialBosses, createInitialSettlements } from './data/catalog';
import {
  buildAlertLines,
  getWindowsBinaryIconDataURL,
  playAlertTone,
  speakAlert
} from './utils/media';
import { MIN, formatDateISO, formatHMS } from './utils/time';

const PEER_USERS = [
  { id: 'u2', name: '김전사', status: 'active' },
  { id: 'u3', name: '박궁수', status: 'active' },
  { id: 'u4', name: '이법사', status: 'away' },
  { id: 'u5', name: '최힐러', status: 'active' },
  { id: 'u6', name: '정단검', status: 'away' },
  { id: 'u7', name: '한기사', status: 'active' }
];

const DEFAULT_SETTINGS = {
  alertMins: { 0: true, 1: true, 2: false, 3: false, 5: true },
  alertContent: 'full',
  sound: true,
  soundVolume: 75,
  voice: false,
  voiceVolume: 80,
  fontSize: 'md',
  theme: 'dark'
};

function isEditingInsideCard() {
  const el = document.activeElement;
  return Boolean(
    el && (el.closest('#scheduleList') || el.closest('#settlementList')) && el.tagName === 'INPUT'
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('schedule');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [serverOpenTime, setServerOpenTime] = useState('05:00');
  const [bosses, setBosses] = useState(() =>
    createInitialBosses(Date.now()).sort((a, b) => a.nextSpawnAt - b.nextSpawnAt)
  );
  const [settlements, setSettlements] = useState(() => createInitialSettlements(Date.now()));
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [filters, setFilters] = useState({ boss: '', item: '', participant: '' });
  const [dateStart, setDateStart] = useState(() => formatDateISO(Date.now() - 7 * 86400 * 1000));
  const [dateEnd, setDateEnd] = useState(() => formatDateISO(Date.now()));
  const [editingBossId, setEditingBossId] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [localAway, setLocalAway] = useState(false);

  const [isScrolling, setIsScrolling] = useState(false);
  const [scrollHover, setScrollHover] = useState(false);

  const paneRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const lastInteractionRef = useRef(Date.now());
  const lastUserInputRef = useRef(Date.now());
  const settingsRef = useRef(settings);
  const bossesRef = useRef(bosses);

  settingsRef.current = settings;
  bossesRef.current = bosses;

  // Global mouse/keyboard activity tracker (5+ min idle -> 자리비움)
  useEffect(() => {
    const markActive = () => {
      lastUserInputRef.current = Date.now();
      setLocalAway((prev) => (prev ? false : prev));
    };
    const events = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
    };
  }, []);

  const presenceUsers = useMemo(
    () => [
      { id: 'u_me', name: '내캐릭', status: localAway ? 'away' : 'active' },
      ...PEER_USERS
    ],
    [localAway]
  );

  const iconSrc = useMemo(() => getWindowsBinaryIconDataURL(), []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.fontsize = settings.fontSize;
  }, [settings.fontSize]);

  const touchInteraction = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  const pushFallbackToast = useCallback((line1, line2) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, line1, line2, closing: false }]);
    setTimeout(() => {
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 240);
    }, 4500);
  }, []);

  const triggerWindowsNotification = useCallback(
    (boss, minutesLeft) => {
      const cfg = settingsRef.current;
      const { line1, line2 } = buildAlertLines(boss, minutesLeft, cfg.alertContent);

      if (cfg.sound) playAlertTone(cfg.soundVolume);

      const spoken =
        minutesLeft === 0
          ? cfg.alertContent === 'remain'
            ? '보스가 등장했습니다.'
            : `${boss.name}, 지금 등장했습니다.`
          : cfg.alertContent === 'remain'
            ? `다음 보스 등장 ${minutesLeft}분 전입니다.`
            : `${boss.name}, ${minutesLeft}분 후 등장 예정입니다.`;
      speakAlert(spoken, cfg.voice, cfg.voiceVolume);

      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          try {
            new Notification('BOSS TIME', {
              body: `${line1}\n${line2}`,
              icon: iconSrc,
              silent: !cfg.sound
            });
            return;
          } catch (_) {}
        } else if (Notification.permission === 'default') {
          Notification.requestPermission()
            .then((perm) => {
              if (perm === 'granted') {
                new Notification('BOSS TIME', {
                  body: `${line1}\n${line2}`,
                  icon: iconSrc,
                  silent: !cfg.sound
                });
              } else {
                pushFallbackToast(line1, line2);
              }
            })
            .catch(() => pushFallbackToast(line1, line2));
          return;
        }
      }
      pushFallbackToast(line1, line2);
    },
    [iconSrc, pushFallbackToast]
  );

  // Unified 1-second background ticker (runs on ALL tabs)
  useEffect(() => {
    const timer = setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (currentNow - lastUserInputRef.current >= 5 * MIN) {
        setLocalAway(true);
      }

      const cfg = settingsRef.current;
      const currentBosses = bossesRef.current;
      const transferredRecords = [];
      let changed = false;

      const updatedBosses = currentBosses.map((b) => {
        const diff = b.nextSpawnAt - currentNow;
        let nextAlerted = b.alerted;
        let nextLocked = b.actionLocked;
        let nextItems = b.items;
        let nextExpanded = b.expanded;
        let bossMutated = false;

        [5, 3, 2, 1, 0].forEach((m) => {
          if (!cfg.alertMins[m] || nextAlerted[m]) return;
          const hit =
            m === 0
              ? diff <= 0 && diff > -10000
              : diff <= m * MIN && diff > (m - 0.15) * MIN;
          if (hit) {
            nextAlerted = { ...nextAlerted, [m]: true };
            bossMutated = true;
            triggerWindowsNotification(b, m);
          }
        });

        if (diff <= 0) {
          if (nextLocked) {
            nextLocked = false;
            bossMutated = true;
          }
          if (nextItems.length > 0) {
            nextItems.forEach((it) => {
              if (!it.name && !it.price && !it.memo) return;
              transferredRecords.push({
                id: `s_${currentNow}_${Math.random().toString(36).slice(2, 6)}`,
                killTime: b.lastCutAt || currentNow,
                bossName: b.name,
                prob: b.prob ?? 100,
                bossStage: 'normal',
                grade: b.grade,
                itemName: it.name || '미지정 아이템',
                amount: Number(it.price) || 0,
                memo: it.memo || '',
                settled: false
              });
            });
            nextItems = [];
            nextExpanded = false;
            bossMutated = true;
          }
        }

        if (!bossMutated) return b;
        changed = true;
        return {
          ...b,
          alerted: nextAlerted,
          actionLocked: nextLocked,
          items: nextItems,
          expanded: nextExpanded
        };
      });

      // Background auto-sort: 1 min idle OR nearest upcoming boss >= 5 min left (with 5s post-click grace)
      let finalBosses = updatedBosses;
      if (!isEditingInsideCard() && updatedBosses.length > 1) {
        const idleMs = currentNow - lastInteractionRef.current;
        const nearestRemain = Math.min(...updatedBosses.map((b) => b.nextSpawnAt - currentNow));
        const shouldAutoSort = idleMs >= 60000 || (nearestRemain >= 5 * MIN && idleMs >= 5000);
        if (shouldAutoSort) {
          const beforeIds = updatedBosses.map((b) => b.id).join(',');
          const sorted = [...updatedBosses].sort((a, b) => a.nextSpawnAt - b.nextSpawnAt);
          if (beforeIds !== sorted.map((b) => b.id).join(',')) {
            finalBosses = sorted;
            changed = true;
          }
        }
      }

      if (changed) setBosses(finalBosses);
      if (transferredRecords.length > 0) {
        setSettlements((prev) => [...transferredRecords, ...prev]);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [triggerWindowsNotification]);

  // Schedule Actions
  const handleResetAll = useCallback(() => {
    touchInteraction();
    const [sh, sm] = serverOpenTime.split(':').map(Number);
    const base = new Date();
    base.setHours(sh, sm, 0, 0);
    const openMs = base.getTime();

    setBosses((prev) =>
      prev
        .map((b) => ({
          ...b,
          lastCutAt: openMs,
          nextSpawnAt: openMs + b.initialDelayMin * MIN,
          actionLocked: false,
          missCount: 0,
          alerted: {}
        }))
        .sort((a, b) => a.nextSpawnAt - b.nextSpawnAt)
    );
  }, [serverOpenTime, touchInteraction]);

  const handleToggleExpand = useCallback(
    (id) => {
      touchInteraction();
      setBosses((prev) => prev.map((b) => (b.id === id ? { ...b, expanded: !b.expanded } : b)));
    },
    [touchInteraction]
  );

  const handleUpdateRegion = useCallback(
    (id, region) => {
      touchInteraction();
      setBosses((prev) => prev.map((b) => (b.id === id ? { ...b, region } : b)));
    },
    [touchInteraction]
  );

  const handleCut = useCallback(
    (id) => {
      touchInteraction();
      const t = Date.now();
      setBosses((prev) =>
        prev.map((b) =>
          b.id === id && !b.actionLocked
            ? {
                ...b,
                lastCutAt: t,
                nextSpawnAt: t + b.respawnMin * MIN,
                actionLocked: true,
                missCount: 0,
                alerted: {}
              }
            : b
        )
      );
    },
    [touchInteraction]
  );

  const handleMiss = useCallback(
    (id) => {
      touchInteraction();
      setBosses((prev) =>
        prev.map((b) => {
          if (b.id !== id || b.actionLocked) return b;
          const base = b.lastCutAt || b.nextSpawnAt;
          const nextCut = base + b.respawnMin * MIN;
          return {
            ...b,
            lastCutAt: nextCut,
            nextSpawnAt: nextCut + b.respawnMin * MIN,
            actionLocked: true,
            missCount: (b.missCount || 0) + 1,
            alerted: {}
          };
        })
      );
    },
    [touchInteraction]
  );

  const handleDirectTime = useCallback(
    (id, ms) => {
      touchInteraction();
      setBosses((prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                lastCutAt: ms,
                nextSpawnAt: ms + b.respawnMin * MIN,
                actionLocked: false,
                missCount: 0,
                alerted: {}
              }
            : b
        )
      );
    },
    [touchInteraction]
  );

  const handleUpdateItem = useCallback(
    (bossId, itemId, patch) => {
      touchInteraction();
      setBosses((prev) =>
        prev.map((b) =>
          b.id === bossId
            ? {
                ...b,
                items: b.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
              }
            : b
        )
      );
    },
    [touchInteraction]
  );

  const handleAddDraftItem = useCallback(
    (bossId, draftItem) => {
      touchInteraction();
      const newItem = {
        id: `bi_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: draftItem.name || '',
        price: draftItem.price || '',
        memo: draftItem.memo || ''
      };
      setBosses((prev) =>
        prev.map((b) => (b.id === bossId ? { ...b, items: [...b.items, newItem] } : b))
      );
    },
    [touchInteraction]
  );

  const handleDeleteItem = useCallback(
    (bossId, itemId) => {
      touchInteraction();
      setBosses((prev) =>
        prev.map((b) =>
          b.id === bossId ? { ...b, items: b.items.filter((it) => it.id !== itemId) } : b
        )
      );
    },
    [touchInteraction]
  );

  const handleAddBoss = useCallback(() => {
    touchInteraction();
    const t = Date.now();
    setBosses((prev) => [
      ...prev,
      {
        id: `b_${t}`,
        region: '',
        name: '새 보스',
        prob: 100,
        grade: 'heroic',
        initialDelayMin: 0,
        respawnMin: 240,
        lastCutAt: t,
        nextSpawnAt: t + 240 * MIN,
        actionLocked: false,
        missCount: 0,
        expanded: false,
        alerted: {},
        items: []
      }
    ]);
  }, [touchInteraction]);

  const handleConfirmModal = useCallback(
    (bossId, patch) => {
      touchInteraction();
      setBosses((prev) => prev.map((b) => (b.id === bossId ? { ...b, ...patch } : b)));
      setEditingBossId(null);
    },
    [touchInteraction]
  );

  const handleDeleteBoss = useCallback(
    (bossId) => {
      touchInteraction();
      setBosses((prev) => prev.filter((b) => b.id !== bossId));
      setEditingBossId(null);
    },
    [touchInteraction]
  );

  // Settlement filtering & metrics
  const pendingBadgeCount = useMemo(
    () => settlements.filter((s) => !s.settled).length,
    [settlements]
  );

  const filteredSettlements = useMemo(() => {
    const fBoss = filters.boss.trim().toLowerCase();
    const fItem = filters.item.trim().toLowerCase();
    const fPart = filters.participant.trim().toLowerCase();
    return settlements.filter((s) => {
      const iso = formatDateISO(s.killTime);
      if (dateStart && iso < dateStart) return false;
      if (dateEnd && iso > dateEnd) return false;
      if (fBoss && !s.bossName.toLowerCase().includes(fBoss)) return false;
      if (fItem && !(s.itemName || '').toLowerCase().includes(fItem)) return false;
      if (fPart && !(s.memo || '').toLowerCase().includes(fPart)) return false;
      return true;
    });
  }, [settlements, filters, dateStart, dateEnd]);

  const summary = useMemo(() => {
    const totalSum = filteredSettlements.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
    const pendingSum = filteredSettlements
      .filter((s) => !s.settled)
      .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
    return { count: filteredSettlements.length, pendingSum, totalSum };
  }, [filteredSettlements]);

  const editingBoss = useMemo(
    () => bosses.find((b) => b.id === editingBossId) || null,
    [bosses, editingBossId]
  );

  // Auto-hide slim scrollbar handlers
  const handlePaneScroll = () => {
    setIsScrolling(true);
    clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => setIsScrolling(false), 900);
  };

  const handlePaneMouseMove = (e) => {
    if (!paneRef.current) return;
    const rect = paneRef.current.getBoundingClientRect();
    setScrollHover(rect.right - e.clientX <= 16);
  };

  return (
    <>
      <GoogleSheetsBackdrop />

      <div className="app-shell">
        <header className="top-nav">
          <div className="top-nav-inner">
            <PresenceTicker users={presenceUsers} />
            <nav className="nav-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                className={`nav-tab${activeTab === 'schedule' ? ' active' : ''}`}
                onClick={() => setActiveTab('schedule')}
              >
                스케줄
              </button>
              <button
                type="button"
                role="tab"
                className={`nav-tab${activeTab === 'settlement' ? ' active' : ''}`}
                onClick={() => setActiveTab('settlement')}
              >
                정산
                <span className="nav-badge tabular">{pendingBadgeCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                className={`nav-tab${activeTab === 'settings' ? ' active' : ''}`}
                onClick={() => setActiveTab('settings')}
              >
                환경설정
              </button>
            </nav>
            <div className="live-clock tabular">{formatHMS(nowMs)}</div>
          </div>
        </header>

        {activeTab === 'schedule' && (
          <ServerOpenBar
            serverOpenTime={serverOpenTime}
            onChangeServerTime={setServerOpenTime}
            onResetAll={handleResetAll}
          />
        )}

        {activeTab === 'settlement' && (
          <SettlementFilterBar
            settlements={settlements}
            filters={filters}
            onChangeFilter={(key, val) => setFilters((prev) => ({ ...prev, [key]: val }))}
            onClearFilters={() => setFilters({ boss: '', item: '', participant: '' })}
          />
        )}

        <main className="view-container">
          <section
            ref={paneRef}
            className={`view-pane slim-scroll${activeTab === 'settlement' ? ' settlement-pane' : ''}${isScrolling ? ' is-scrolling' : ''}${scrollHover ? ' scroll-hover' : ''}`}
            onScroll={handlePaneScroll}
            onMouseMove={handlePaneMouseMove}
            onMouseLeave={() => setScrollHover(false)}
          >
            {activeTab === 'schedule' && (
              <ScheduleView
                bosses={bosses}
                nowMs={nowMs}
                paneRef={paneRef}
                onToggleExpand={handleToggleExpand}
                onUpdateRegion={handleUpdateRegion}
                onCut={handleCut}
                onMiss={handleMiss}
                onDirectTime={handleDirectTime}
                onOpenGear={setEditingBossId}
                onUpdateItem={handleUpdateItem}
                onAddDraftItem={handleAddDraftItem}
                onDeleteItem={handleDeleteItem}
                onAddBoss={handleAddBoss}
                onInteraction={touchInteraction}
              />
            )}

            {activeTab === 'settlement' && (
              <SettlementView
                filteredSettlements={filteredSettlements}
                onUpdateMemo={(id, memo) =>
                  setSettlements((prev) => prev.map((s) => (s.id === id ? { ...s, memo } : s)))
                }
                onToggleSettled={(id) =>
                  setSettlements((prev) =>
                    prev.map((s) => (s.id === id ? { ...s, settled: !s.settled } : s))
                  )
                }
                onChangeBossStage={(id, bossStage) =>
                  setSettlements((prev) =>
                    prev.map((s) => (s.id === id ? { ...s, bossStage } : s))
                  )
                }
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                sampleBoss={bosses[0]}
                iconSrc={iconSrc}
                onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
                onTestAlert={() =>
                  triggerWindowsNotification(
                    bosses[0] || {
                      name: '오르펜',
                      prob: 100,
                      region: '포자의 바다',
                      nextSpawnAt: Date.now() + 5 * MIN
                    },
                    5
                  )
                }
              />
            )}
          </section>
        </main>
      </div>

      {activeTab === 'settlement' && (
        <SettlementDock
          dateStart={dateStart}
          dateEnd={dateEnd}
          onChangeDateStart={setDateStart}
          onChangeDateEnd={setDateEnd}
          count={summary.count}
          pendingSum={summary.pendingSum}
          totalSum={summary.totalSum}
        />
      )}

      <BossSettingsModal
        boss={editingBoss}
        onConfirm={handleConfirmModal}
        onDelete={handleDeleteBoss}
        onClose={() => setEditingBossId(null)}
      />

      <ToastStack toasts={toasts} iconSrc={iconSrc} />

      <button
        className="scroll-top-btn"
        type="button"
        aria-label="맨 위로"
        onClick={() => paneRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="18 15 12 9 6 15" />
        </svg>
      </button>
    </>
  );
}
