import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BossSettingsModal from './components/BossSettingsModal';
import DoubleClickField from './components/DoubleClickField';
import GoogleSheetsBackdrop from './components/GoogleSheetsBackdrop';
import ScheduleView, { ServerOpenBar } from './components/ScheduleView';
import SettlementView, {
  SettlementDock,
  SettlementFilterBar,
  extractParticipantsFromMemo
} from './components/SettlementView';
import SettingsView from './components/SettingsView';
import ToastStack from './components/ToastStack';
import { GRADE_META, createInitialBosses, createInitialSettlements } from './data/catalog';
import {
  buildAlertLines,
  buildDelayAlertLines,
  enqueueBossVoiceBatch,
  getWindowsBinaryIconDataURL,
  playAlertTone,
  preloadVoicePack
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

const CLAN_STORAGE_KEY = 'boss_time_clan_v1';

function loadInitialClanNames() {
  try {
    const raw = localStorage.getItem(CLAN_STORAGE_KEY);
    if (!raw) return { clanName: '', allianceName: '' };
    const parsed = JSON.parse(raw);
    return {
      clanName: typeof parsed.clanName === 'string' ? parsed.clanName : '',
      allianceName: typeof parsed.allianceName === 'string' ? parsed.allianceName : ''
    };
  } catch (_) {
    return { clanName: '', allianceName: '' };
  }
}

const DEFAULT_SETTINGS = {
  alertMins: { 0: true, 1: true, 2: false, 3: false, 5: true },
  delayAlertMin: 60,
  alertContent: 'full',
  sound: true,
  soundVolume: 75,
  voice: true,
  voiceVolume: 75,
  voiceSpeed: 25,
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
  const [clanNames, setClanNames] = useState(() => loadInitialClanNames());
  const [showWorldBosses, setShowWorldBosses] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [localAway, setLocalAway] = useState(false);

  const [isScrolling, setIsScrolling] = useState(false);
  const [scrollHover, setScrollHover] = useState(false);

  const paneRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const lastInteractionRef = useRef(Date.now());
  const lastUserInputRef = useRef(Date.now());
  const lastDelayAlertKeyRef = useRef(null);
  const toastTimersRef = useRef({});
  const settingsRef = useRef(settings);
  const bossesRef = useRef(bosses);
  const showWorldBossesRef = useRef(showWorldBosses);

  settingsRef.current = settings;
  bossesRef.current = bosses;
  showWorldBossesRef.current = showWorldBosses;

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

  // Preload active speed + fast(50) MP3 voice buffers into Web Audio RAM
  useEffect(() => {
    if (!settings.voice) return;
    preloadVoicePack(
      bossesRef.current.map((b) => b.name),
      settings.voiceSpeed ?? 25
    );
  }, [settings.voice, settings.voiceSpeed]);

  const touchInteraction = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  const dismissToast = useCallback((id) => {
    if (toastTimersRef.current[id]) {
      clearTimeout(toastTimersRef.current[id]);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 240);
  }, []);

  const dismissSpawnToastsForBoss = useCallback(
    (bossId) => {
      setToasts((prev) => {
        prev.forEach((t) => {
          if (t.isSpawnAlert && t.bossId === bossId && toastTimersRef.current[t.id]) {
            clearTimeout(toastTimersRef.current[t.id]);
            delete toastTimersRef.current[t.id];
          }
        });
        return prev.map((t) =>
          t.isSpawnAlert && t.bossId === bossId ? { ...t, closing: true } : t
        );
      });
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => !(t.isSpawnAlert && t.bossId === bossId)));
      }, 240);
    },
    []
  );

  const pushFallbackToast = useCallback(
    (line1, line2, options = {}) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isSpawnAlert = Boolean(options.isSpawnAlert);
      const durationMs = isSpawnAlert ? 25000 : 4500;
      setToasts((prev) => [
        ...prev,
        {
          id,
          title: options.title || 'BOSS TIME',
          line1,
          line2,
          bossId: options.bossId || null,
          isSpawnAlert,
          closing: false
        }
      ]);
      toastTimersRef.current[id] = setTimeout(() => {
        delete toastTimersRef.current[id];
        dismissToast(id);
      }, durationMs);
    },
    [dismissToast]
  );

  const triggerBossAlertsBatch = useCallback(
    (alertList) => {
      if (!alertList || alertList.length === 0) return;
      const cfg = settingsRef.current;

      // Sort by Boss Grade DESC -> Boss Name 가나다 ASC -> minutesLeft ASC
      const sorted = [...alertList].sort((a, b) => {
        const ra = GRADE_META[a.boss.grade]?.rank || 0;
        const rb = GRADE_META[b.boss.grade]?.rank || 0;
        if (rb !== ra) return rb - ra;
        const nameCmp = (a.boss.name || '').localeCompare(b.boss.name || '', 'ko');
        if (nameCmp !== 0) return nameCmp;
        return a.minutesLeft - b.minutesLeft;
      });

      const forceFast = sorted.length >= 2;
      if (cfg.sound) playAlertTone(cfg.soundVolume);

      const voiceEntries = [];
      for (const { boss, minutesLeft } of sorted) {
        const { line1, line2 } = buildAlertLines(boss, minutesLeft, cfg.alertContent);
        const isSpawnAlert = minutesLeft === 0;

        const fallbackText = isSpawnAlert
          ? cfg.alertContent === 'remain'
            ? '보스가 등장했습니다.'
            : `${boss.name}, 등장했습니다.`
          : cfg.alertContent === 'remain'
            ? `보스 등장시간까지 ${minutesLeft}분 남았습니다.`
            : `${boss.name}, 등장시간 ${minutesLeft}분 남았습니다.`;

        voiceEntries.push({
          bossName: boss.name,
          gradeRank: GRADE_META[boss.grade]?.rank || 0,
          minutesLeft,
          contentMode: cfg.alertContent,
          speed: cfg.voiceSpeed ?? 25,
          volume: cfg.voiceVolume,
          fallbackText,
          forceFast
        });

        pushFallbackToast(line1, line2, {
          bossId: boss.id || null,
          isSpawnAlert
        });

        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('BOSS TIME', {
              body: `${line1}\n${line2}`,
              icon: iconSrc,
              silent: !cfg.sound
            });
          } catch (_) {}
        }
      }

      enqueueBossVoiceBatch(voiceEntries, cfg.voice);
    },
    [iconSrc, pushFallbackToast]
  );

  const triggerWindowsNotification = useCallback(
    (boss, minutesLeft) => {
      triggerBossAlertsBatch([{ boss, minutesLeft }]);
    },
    [triggerBossAlertsBatch]
  );

  const triggerDelayNotification = useCallback(
    (boss, thresholdMin, currentNow) => {
      const cfg = settingsRef.current;
      const { line1, line2, spoken } = buildDelayAlertLines(
        boss,
        thresholdMin,
        currentNow,
        cfg.alertContent
      );

      if (cfg.sound) playAlertTone(cfg.soundVolume);

      const remainMin = Math.max(1, Math.ceil((boss.nextSpawnAt - currentNow) / MIN));
      enqueueBossVoiceBatch(
        [
          {
            bossName: boss.name,
            gradeRank: GRADE_META[boss.grade]?.rank || 0,
            minutesLeft: remainMin,
            contentMode: cfg.alertContent,
            speed: cfg.voiceSpeed ?? 25,
            volume: cfg.voiceVolume,
            fallbackText: spoken,
            forceFast: false
          }
        ],
        cfg.voice
      );

      pushFallbackToast(line1, line2, {
        title: 'BOSS TIME · 등장 지연 알림',
        isSpawnAlert: false
      });

      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('BOSS TIME · 등장 지연 알림', {
            body: `${line1}\n${line2}`,
            icon: iconSrc,
            silent: !cfg.sound
          });
        } catch (_) {}
      }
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
      const triggeredAlerts = [];
      let changed = false;

      const updatedBosses = currentBosses.map((b) => {
        const diff = b.nextSpawnAt - currentNow;
        let nextAlerted = b.alerted;
        let nextLocked = b.actionLocked;
        let nextItems = b.items;
        let nextExpanded = b.expanded;
        let nextLastCutAt = b.lastCutAt;
        let nextSpawnAt = b.nextSpawnAt;
        let nextMissCount = b.missCount || 0;
        let nextAutoMissedAt = b.autoMissedAt;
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
            // Hidden world bosses keep running their schedule, but suppress alerts while hidden
            if (!b.isWorldBoss || showWorldBossesRef.current) {
              triggeredAlerts.push({ boss: b, minutesLeft: m });
            }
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

          // Auto-click Miss if 5+ minutes elapsed after spawn without Cut/Miss input
          if (currentNow - nextSpawnAt >= 5 * MIN) {
            const respawnMs = Math.max(1, Number(b.respawnMin) || 60) * MIN;
            let guard = 0;
            while (currentNow - nextSpawnAt >= 5 * MIN && guard < 100) {
              nextLastCutAt = nextSpawnAt;
              nextSpawnAt += respawnMs;
              nextMissCount += 1;
              guard += 1;
            }
            nextLocked = true;
            nextAlerted = {};
            nextAutoMissedAt = currentNow;
            bossMutated = true;
          }
        }

        if (!bossMutated) return b;
        changed = true;
        return {
          ...b,
          lastCutAt: nextLastCutAt,
          nextSpawnAt,
          missCount: nextMissCount,
          autoMissedAt: nextAutoMissedAt,
          alerted: nextAlerted,
          actionLocked: nextLocked,
          items: nextItems,
          expanded: nextExpanded
        };
      });

      // Background auto-sort: 1 min idle OR nearest upcoming boss >= 5 min left (with 5s post-click grace)
      // On re-sort, automatically re-enable locked Cut/Miss buttons
      let finalBosses = updatedBosses;
      if (!isEditingInsideCard() && updatedBosses.length > 0) {
        const idleMs = currentNow - lastInteractionRef.current;
        const nearestRemain = Math.min(...updatedBosses.map((b) => b.nextSpawnAt - currentNow));
        const shouldAutoSort = idleMs >= 60000 || (nearestRemain >= 5 * MIN && idleMs >= 5000);
        if (shouldAutoSort) {
          const beforeIds = updatedBosses.map((b) => b.id).join(',');
          const anyLocked = updatedBosses.some((b) => b.actionLocked);
          const sorted = [...updatedBosses].sort((a, b) => a.nextSpawnAt - b.nextSpawnAt);
          const orderChanged = beforeIds !== sorted.map((b) => b.id).join(',');
          if (orderChanged || anyLocked) {
            finalBosses = sorted.map((b) =>
              b.actionLocked ? { ...b, actionLocked: false } : b
            );
            changed = true;
          }
        }
      }

      // Check Delay Alert (등장 지연 알림):
      // Only consider currently visible bosses (hidden world bosses do not trigger alerts)
      const thresholdMin = Number(cfg.delayAlertMin) || 0;
      const alertPool = showWorldBossesRef.current
        ? finalBosses
        : finalBosses.filter((b) => !b.isWorldBoss);
      if (thresholdMin <= 0 || alertPool.length === 0) {
        lastDelayAlertKeyRef.current = null;
      } else {
        const thresholdMs = thresholdMin * MIN;
        const hasSoonBoss = alertPool.some((b) => b.nextSpawnAt - currentNow < thresholdMs);
        if (hasSoonBoss) {
          lastDelayAlertKeyRef.current = null;
        } else {
          const earliest = alertPool.reduce(
            (best, b) => (!best || b.nextSpawnAt < best.nextSpawnAt ? b : best),
            null
          );
          if (earliest) {
            const delayKey = `${thresholdMin}:${earliest.id}:${earliest.nextSpawnAt}`;
            if (lastDelayAlertKeyRef.current !== delayKey) {
              lastDelayAlertKeyRef.current = delayKey;
              triggerDelayNotification(earliest, thresholdMin, currentNow);
            }
          }
        }
      }

      if (triggeredAlerts.length > 0) {
        triggerBossAlertsBatch(triggeredAlerts);
      }

      if (changed) setBosses(finalBosses);
      if (transferredRecords.length > 0) {
        setSettlements((prev) => [...transferredRecords, ...prev]);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [triggerBossAlertsBatch, triggerDelayNotification]);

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
      dismissSpawnToastsForBoss(id);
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
    [touchInteraction, dismissSpawnToastsForBoss]
  );

  const handleMiss = useCallback(
    (id) => {
      touchInteraction();
      dismissSpawnToastsForBoss(id);
      setBosses((prev) =>
        prev.map((b) => {
          if (b.id !== id || b.actionLocked) return b;
          const missedSpawnAt = b.nextSpawnAt || (b.lastCutAt || Date.now()) + b.respawnMin * MIN;
          return {
            ...b,
            lastCutAt: missedSpawnAt,
            nextSpawnAt: missedSpawnAt + b.respawnMin * MIN,
            actionLocked: true,
            missCount: (b.missCount || 0) + 1,
            alerted: {}
          };
        })
      );
    },
    [touchInteraction, dismissSpawnToastsForBoss]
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

  const handleUpdateClanName = useCallback((key, val) => {
    setClanNames((prev) => {
      const next = { ...prev, [key]: val.trim() };
      try {
        localStorage.setItem(CLAN_STORAGE_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
  }, []);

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
      if (fPart) {
        const users = extractParticipantsFromMemo(s.memo);
        if (!users.some((name) => name.toLowerCase().includes(fPart))) return false;
      }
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

  const visibleBosses = useMemo(
    () => (showWorldBosses ? bosses : bosses.filter((b) => !b.isWorldBoss)),
    [bosses, showWorldBosses]
  );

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
            <div className="top-nav-left">
              <div className="clan-name-group">
                <DoubleClickField
                  className="clan-name-field"
                  value={clanNames.clanName}
                  displayText={clanNames.clanName}
                  placeholder="혈맹 이름"
                  inputPlaceholder="혈맹 이름"
                  onCommit={(v) => handleUpdateClanName('clanName', v)}
                />
                <span className="clan-sep" aria-hidden="true" />
                <DoubleClickField
                  className="clan-name-field"
                  value={clanNames.allianceName}
                  displayText={clanNames.allianceName}
                  placeholder="연합 이름"
                  inputPlaceholder="연합 이름"
                  onCommit={(v) => handleUpdateClanName('allianceName', v)}
                />
              </div>
            </div>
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
            showWorldBosses={showWorldBosses}
            onToggleWorldBosses={() => setShowWorldBosses((v) => !v)}
            presenceUsers={presenceUsers}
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
                bosses={visibleBosses}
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
                onUpdateAmount={(id, amount) =>
                  setSettlements((prev) => prev.map((s) => (s.id === id ? { ...s, amount } : s)))
                }
                onSetWinner={(id, winner) =>
                  setSettlements((prev) => prev.map((s) => (s.id === id ? { ...s, winner } : s)))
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
                sampleBoss={visibleBosses[0]}
                iconSrc={iconSrc}
                onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
                onTestAlert={(min = 5) =>
                  triggerWindowsNotification(
                    visibleBosses[0] || {
                      id: 'b_orfen',
                      name: '오르펜',
                      prob: 33,
                      region: '오렌 / 포자의 바다',
                      nextSpawnAt: Date.now() + min * MIN
                    },
                    min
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

      <ToastStack
        toasts={toasts}
        iconSrc={iconSrc}
        onCutBoss={handleCut}
        onMissBoss={handleMiss}
        onDismissToast={dismissToast}
      />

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
