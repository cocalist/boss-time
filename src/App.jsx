import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BossSettingsModal from './components/BossSettingsModal';
import DoubleClickField from './components/DoubleClickField';
import DustDissolvePortal from './components/DustDissolvePortal';
import { createStarterDrawnCards, generateThreeGachaCards } from './components/GachaCardCore';
import GachaShowcaseModal from './components/GachaShowcaseModal';
import GachaView from './components/GachaView';
import GoogleSheetsBackdrop from './components/GoogleSheetsBackdrop';
import PresenceTicker from './components/PresenceTicker';
import ScheduleView, { ServerOpenBar } from './components/ScheduleView';
import ServerSelectModal from './components/ServerSelectModal';
import SettlementBidModal from './components/SettlementBidModal';
import SettlementItemModal from './components/SettlementItemModal';
import SettlementView, {
  SettlementDock,
  SettlementFilterBar,
  extractParticipantsFromMemo
} from './components/SettlementView';
import SettingsView from './components/SettingsView';
import ToastStack from './components/ToastStack';
import {
  GRADE_META,
  createInitialBosses,
  createInitialSettlements,
  getItemIconUrls
} from './data/catalog';
import { useT } from './i18n/translations';
import {
  buildAlertLines,
  buildDelayAlertLines,
  enqueueBossVoiceBatch,
  getWindowsBinaryIconDataURL,
  isVoiceBusy,
  onVoiceIdle,
  playAlertTone,
  preloadVoicePack,
  setFocusDucking
} from './utils/media';
import {
  MIN,
  computeNextFixedSpawnAt,
  formatDateISO,
  formatHMS,
  getGachaCycleKey
} from './utils/time';

// Auth-ready current user identity (will automatically sync with future login session)
// role: 'monarch' (군주) | 'member' (혈맹원)
const DEFAULT_CURRENT_USER = {
  id: 'u_me',
  name: '내캐릭',
  role: 'monarch',
  isAuthenticated: false
};

const PEER_USERS = [
  { id: 'u2', name: '김전사', status: 'active' },
  { id: 'u3', name: '박궁수', status: 'active' },
  { id: 'u4', name: '이법사', status: 'away' },
  { id: 'u5', name: '최힐러', status: 'active' },
  { id: 'u6', name: '정단검', status: 'away' },
  { id: 'u7', name: '한기사', status: 'active' }
];

const CLAN_STORAGE_KEY = 'boss_time_clan_v1';
const SERVER_STORAGE_KEY = 'boss_time_servers_v1';
const SUB_BONUS_STORAGE_KEY = 'boss_time_sub_bonus_v1';
const SUB_STATE_STORAGE_KEY = 'boss_time_subscription_v1';
const GACHA_ROUND_STORAGE_KEY = 'boss_time_gacha_round_v2';
const GACHA_HISTORY_STORAGE_KEY = 'boss_time_gacha_history_v2';

function loadInitialSubscription() {
  let legacyBonus = 0;
  try {
    const legacyRaw = localStorage.getItem(SUB_BONUS_STORAGE_KEY);
    const n = Number(legacyRaw);
    if (Number.isFinite(n) && n > 0) legacyBonus = Math.floor(n);
  } catch (_) {}

  const fallback = {
    remainingDays: 30,
    availableGachaDays: legacyBonus,
    usedGachaDays: 0
  };

  try {
    const raw = localStorage.getItem(SUB_STATE_STORAGE_KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw);
    return {
      remainingDays: Number.isFinite(Number(p.remainingDays)) ? Math.max(0, Math.floor(Number(p.remainingDays))) : 30,
      availableGachaDays: Number.isFinite(Number(p.availableGachaDays))
        ? Math.max(0, Math.floor(Number(p.availableGachaDays)))
        : legacyBonus,
      usedGachaDays: Number.isFinite(Number(p.usedGachaDays))
        ? Math.max(0, Math.floor(Number(p.usedGachaDays)))
        : 0
    };
  } catch (_) {
    return fallback;
  }
}

function createFreshGachaRound(cycleKey) {
  return {
    cycleKey,
    cards: generateThreeGachaCards(),
    pickedSlot: null,
    revealAll: false,
    lastRewardBanner: null
  };
}

function loadInitialGachaRound() {
  const curCycle = getGachaCycleKey(Date.now());
  try {
    const raw = localStorage.getItem(GACHA_ROUND_STORAGE_KEY);
    if (!raw) return createFreshGachaRound(curCycle);
    const p = JSON.parse(raw);
    if (p && p.cycleKey === curCycle && Array.isArray(p.cards) && p.cards.length === 3) {
      return {
        cycleKey: p.cycleKey,
        cards: p.cards,
        pickedSlot: typeof p.pickedSlot === 'number' ? p.pickedSlot : null,
        revealAll: Boolean(p.revealAll),
        lastRewardBanner: p.lastRewardBanner || null
      };
    }
  } catch (_) {}
  return createFreshGachaRound(curCycle);
}

function loadInitialGachaHistory(ownerName) {
  try {
    const raw = localStorage.getItem(GACHA_HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.item?.n) {
        return parsed;
      }
    }
  } catch (_) {}
  return createStarterDrawnCards(ownerName, Date.now());
}

function loadInitialServers() {
  const fallback = {
    primary: { id: 'primary', world: '바츠', num: 1, emblem: 'house', label: '바츠 1' },
    extras: [],
    activeId: 'primary'
  };
  try {
    const raw = localStorage.getItem(SERVER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      primary: parsed.primary?.world
        ? { emblem: 'house', ...parsed.primary }
        : fallback.primary,
      extras: Array.isArray(parsed.extras) ? parsed.extras : [],
      activeId: parsed.activeId || 'primary'
    };
  } catch (_) {
    return fallback;
  }
}

function isInDoNotDisturb(nowMs, cfg) {
  if (!cfg?.dndEnabled) return false;
  const parseMin = (hhmm) => {
    const [h, m] = String(hhmm || '00:00').split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const startMin = parseMin(cfg.dndStart || '00:00');
  const endMin = parseMin(cfg.dndEnd || '07:00');
  if (startMin === endMin) return false;
  const d = new Date(nowMs);
  const curMin = d.getHours() * 60 + d.getMinutes();
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Overnight window e.g. 23:00 ~ 07:00
  return curMin >= startMin || curMin < endMin;
}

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
  preAlertSec: 0,
  delayAlertMin: 60,
  alertArea: { browser: true, system: true },
  alertContent: 'full',
  alertDurationSec: 10,
  alertDurationAuto: true,
  cutMissDurationSec: 60,
  dndEnabled: false,
  dndStart: '00:00',
  dndEnd: '07:00',
  sound: true,
  soundVolume: 75,
  voice: true,
  voiceVolume: 75,
  voiceSpeed: 25,
  focusDucking: false,
  fontSize: 'md',
  theme: 'dark',
  lang: 'ko'
};

function isEditingInsideCard() {
  const el = document.activeElement;
  return Boolean(
    el && (el.closest('#scheduleList') || el.closest('#settlementList')) && el.tagName === 'INPUT'
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('schedule');
  const [viewMode, setViewMode] = useState('max');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [serverState, setServerState] = useState(() => loadInitialServers());
  const [serverOpenTimeByServer, setServerOpenTimeByServer] = useState({ primary: '05:00' });
  const [bossesByServer, setBossesByServer] = useState(() => {
    const now = Date.now();
    const initSrv = loadInitialServers();
    const map = {
      primary: createInitialBosses(now).sort((a, b) => a.nextSpawnAt - b.nextSpawnAt)
    };
    (initSrv.extras || []).forEach((srv) => {
      map[srv.id] = createInitialBosses(now).sort((a, b) => a.nextSpawnAt - b.nextSpawnAt);
    });
    return map;
  });
  const activeServerId = serverState.activeId || 'primary';
  const activeServerIdRef = useRef(activeServerId);
  activeServerIdRef.current = activeServerId;

  const bosses = useMemo(
    () => bossesByServer[activeServerId] || bossesByServer.primary || [],
    [bossesByServer, activeServerId]
  );

  const setBosses = useCallback((updater) => {
    const sid = activeServerIdRef.current || 'primary';
    setBossesByServer((prev) => {
      const cur =
        prev[sid] || createInitialBosses(Date.now()).sort((a, b) => a.nextSpawnAt - b.nextSpawnAt);
      const next = typeof updater === 'function' ? updater(cur) : updater;
      if (next === cur) return prev;
      return { ...prev, [sid]: next };
    });
  }, []);

  const serverOpenTime = serverOpenTimeByServer[activeServerId] || '05:00';
  const setServerOpenTime = useCallback((val) => {
    const sid = activeServerIdRef.current || 'primary';
    setServerOpenTimeByServer((prev) => ({ ...prev, [sid]: val }));
  }, []);

  const [settlements, setSettlements] = useState(() => createInitialSettlements(Date.now()));
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [scheduleBossFilter, setScheduleBossFilter] = useState('');
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [subState, setSubState] = useState(() => loadInitialSubscription());
  const [subDockOpen, setSubDockOpen] = useState(false);
  const [gachaRound, setGachaRound] = useState(() => loadInitialGachaRound());
  const [gachaHistory, setGachaHistory] = useState(() =>
    loadInitialGachaHistory(DEFAULT_CURRENT_USER.name)
  );
  const [showcaseState, setShowcaseState] = useState({
    open: false,
    card: null,
    originRect: null
  });
  const [filters, setFilters] = useState({ boss: '', item: '', participant: '' });
  const [dateStart, setDateStart] = useState(() => formatDateISO(Date.now() - 7 * 86400 * 1000));
  const [dateEnd, setDateEnd] = useState(() => formatDateISO(Date.now()));
  const [editingBossId, setEditingBossId] = useState(null);
  const [editingSettlementId, setEditingSettlementId] = useState(null);
  const [biddingModalRefState, setBiddingModalRefState] = useState(null); // { settlementId, bidId | null }
  const [expandedBidIds, setExpandedBidIds] = useState(() => new Set());
  const [currentUser] = useState(DEFAULT_CURRENT_USER);
  const [recentCutBosses, setRecentCutBosses] = useState([]);
  const [clanNames, setClanNames] = useState(() => loadInitialClanNames());
  const [showWorldBosses, setShowWorldBosses] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [localAway, setLocalAway] = useState(false);
  const [dissolvingBossIds, setDissolvingBossIds] = useState(() => new Set());
  const [dissolvingSettleIds, setDissolvingSettleIds] = useState(() => new Set());
  const [dustEffects, setDustEffects] = useState([]);

  const [isScrolling, setIsScrolling] = useState(false);
  const [scrollHover, setScrollHover] = useState(false);
  const [navCrowd, setNavCrowd] = useState({
    hideLeft: false,
    hidePresence: false,
    hideMode: false
  });

  const paneRef = useRef(null);
  const topNavInnerRef = useRef(null);
  const topNavLeftRef = useRef(null);
  const navPresenceRef = useRef(null);
  const navTabsRef = useRef(null);
  const modeSegRef = useRef(null);
  const liveClockRef = useRef(null);
  const subDockRef = useRef(null);
  const gachaRevealTimerRef = useRef(null);
  const scrollTimerRef = useRef(null);
  const lastInteractionRef = useRef(Date.now());
  const lastUserInputRef = useRef(Date.now());
  const lastDelayAlertKeyRef = useRef(null);
  const toastTimersRef = useRef({});
  const waitingVoiceToastsRef = useRef(new Set());
  const waitingVoiceNotifsRef = useRef(new Set());
  const dissolvingBossRef = useRef(new Set());
  const dissolvingSettleRef = useRef(new Set());
  const editingBossIdRef = useRef(editingBossId);
  const settingsRef = useRef(settings);
  const bossesRef = useRef(bosses);
  const settlementsRef = useRef(settlements);
  const showWorldBossesRef = useRef(showWorldBosses);

  editingBossIdRef.current = editingBossId;
  settingsRef.current = settings;
  bossesRef.current = bosses;
  settlementsRef.current = settlements;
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
      { id: currentUser.id, name: currentUser.name, status: localAway ? 'away' : 'active' },
      ...PEER_USERS
    ],
    [localAway, currentUser]
  );

  const iconSrc = useMemo(() => getWindowsBinaryIconDataURL(), []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.fontsize = settings.fontSize;
  }, [settings.fontSize]);

  useEffect(() => {
    document.documentElement.dataset.viewmode = viewMode;
  }, [viewMode]);

  useEffect(() => {
    setFocusDucking(Boolean(settings.focusDucking));
  }, [settings.focusDucking]);

  // Auto-reset Today's Game Fortune at daily AM 05:00 boundary (Item #7)
  const gachaCycleKey = getGachaCycleKey(nowMs);
  useEffect(() => {
    setGachaRound((prev) => {
      if (prev.cycleKey === gachaCycleKey) return prev;
      const fresh = createFreshGachaRound(gachaCycleKey);
      try {
        localStorage.setItem(GACHA_ROUND_STORAGE_KEY, JSON.stringify(fresh));
      } catch (_) {}
      return fresh;
    });
  }, [gachaCycleKey]);

  // Close top-right clock subscription drawer on outside click or Escape
  useEffect(() => {
    if (!subDockOpen) return undefined;
    const onPointerDown = (e) => {
      if (liveClockRef.current?.contains(e.target)) return;
      if (subDockRef.current?.contains(e.target)) return;
      setSubDockOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setSubDockOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [subDockOpen]);

  useEffect(() => () => clearTimeout(gachaRevealTimerRef.current), []);

  // Fade out clan/alliance inputs, presence ticker, and MIN/MAX toggle whenever narrow viewport causes overlap
  useEffect(() => {
    const checkNavCrowd = () => {
      const inner = topNavInnerRef.current;
      const leftEl = topNavLeftRef.current;
      const presenceEl = navPresenceRef.current;
      const tabsEl = navTabsRef.current;
      const modeEl = modeSegRef.current;
      const clockEl = liveClockRef.current;
      if (!inner || !leftEl || !tabsEl || !modeEl || !clockEl) return;

      const innerRect = inner.getBoundingClientRect();
      const tabsRect = tabsEl.getBoundingClientRect();
      const leftNaturalW = leftEl.scrollWidth || 196;
      const presenceNaturalW = presenceEl ? presenceEl.offsetWidth || 190 : 0;
      const modeNaturalW = modeEl.offsetWidth || 88;
      const clockNaturalW = clockEl.offsetWidth || 78;
      const margin = 10;

      const presenceLeftEdge = tabsRect.left - presenceNaturalW - 12;
      const hidePresence = presenceNaturalW > 0 && presenceLeftEdge < innerRect.left + 6;
      const hideLeft = hidePresence
        ? innerRect.left + leftNaturalW + margin > tabsRect.left
        : innerRect.left + leftNaturalW + margin > presenceLeftEdge;
      const hideMode = tabsRect.right + margin > innerRect.right - clockNaturalW - 12 - modeNaturalW;

      setNavCrowd((prev) =>
        prev.hideLeft === hideLeft &&
        prev.hidePresence === hidePresence &&
        prev.hideMode === hideMode
          ? prev
          : { hideLeft, hidePresence, hideMode }
      );
    };

    checkNavCrowd();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(checkNavCrowd) : null;
    if (ro && topNavInnerRef.current) ro.observe(topNavInnerRef.current);
    if (ro && navTabsRef.current) ro.observe(navTabsRef.current);
    window.addEventListener('resize', checkNavCrowd);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', checkNavCrowd);
    };
  }, [settings.fontSize, settings.theme]);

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
    waitingVoiceToastsRef.current.delete(id);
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
          if (t.isSpawnAlert && t.bossId === bossId) {
            waitingVoiceToastsRef.current.delete(t.id);
            if (toastTimersRef.current[t.id]) {
              clearTimeout(toastTimersRef.current[t.id]);
              delete toastTimersRef.current[t.id];
            }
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

  // Release any popups that were held open by '자동' once queued voice playback completes
  useEffect(() => {
    return onVoiceIdle(() => {
      const pendingToastIds = [...waitingVoiceToastsRef.current];
      const pendingNotifs = [...waitingVoiceNotifsRef.current];
      if (pendingToastIds.length === 0 && pendingNotifs.length === 0) return;

      waitingVoiceToastsRef.current.clear();
      waitingVoiceNotifsRef.current.clear();

      setTimeout(() => {
        pendingToastIds.forEach((id) => dismissToast(id));
        pendingNotifs.forEach((n) => {
          try {
            n.close();
          } catch (_) {}
        });
      }, 450);
    });
  }, [dismissToast]);

  const scheduleNotifAutoClose = useCallback((notif, isSpawnAlert) => {
    const cfg = settingsRef.current;
    const sec = isSpawnAlert
      ? Number(cfg?.cutMissDurationSec) || 60
      : Number(cfg?.alertDurationSec) || 10;
    const durMs = Math.max(1000, sec * 1000);
    setTimeout(() => {
      const curCfg = settingsRef.current;
      if (curCfg?.alertDurationAuto && curCfg?.voice && isVoiceBusy()) {
        waitingVoiceNotifsRef.current.add(notif);
        return;
      }
      try {
        notif.close();
      } catch (_) {}
    }, durMs);
  }, []);

  const pushFallbackToast = useCallback(
    (line1, line2, options = {}) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isSpawnAlert = Boolean(options.isSpawnAlert);
      const cfg = settingsRef.current;
      const cfgSec = isSpawnAlert
        ? Number(cfg?.cutMissDurationSec) || 60
        : Number(cfg?.alertDurationSec) || 10;
      const durationMs = Math.max(1000, cfgSec * 1000);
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
        const curCfg = settingsRef.current;
        if (curCfg?.alertDurationAuto && curCfg?.voice && isVoiceBusy()) {
          waitingVoiceToastsRef.current.add(id);
          return;
        }
        dismissToast(id);
      }, durationMs);
    },
    [dismissToast]
  );

  // Dust & Smoke Up-Right Disintegration Deletion
  const handleDustEffectDone = useCallback((fxId) => {
    setDustEffects((prev) => prev.filter((fx) => fx.id !== fxId));
  }, []);

  const spawnDustForSelectors = useCallback((selectors) => {
    const isLight = document.documentElement.dataset.theme === 'spreadsheet';
    const nextEffects = [];
    selectors.forEach((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      nextEffects.push({
        id: `dust_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        rect: { left: r.left, top: r.top, width: r.width, height: r.height },
        isLight
      });
    });
    if (nextEffects.length > 0) {
      setDustEffects((prev) => [...prev, ...nextEffects]);
    }
  }, []);

  const dissolveAndDeleteBosses = useCallback(
    (ids) => {
      const fresh = ids.filter((id) => id && !dissolvingBossRef.current.has(id));
      if (fresh.length === 0) return;

      fresh.forEach((id) => dissolvingBossRef.current.add(id));
      spawnDustForSelectors(fresh.map((id) => `[data-boss-id="${id}"]`));
      setDissolvingBossIds(new Set(dissolvingBossRef.current));

      setTimeout(() => {
        const idSet = new Set(fresh);
        setBosses((prev) => prev.filter((b) => !idSet.has(b.id)));
        fresh.forEach((id) => dissolvingBossRef.current.delete(id));
        setDissolvingBossIds(new Set(dissolvingBossRef.current));
      }, 540);
    },
    [spawnDustForSelectors]
  );

  const dissolveAndDeleteSettlements = useCallback(
    (ids) => {
      const fresh = ids.filter((id) => id && !dissolvingSettleRef.current.has(id));
      if (fresh.length === 0) return;

      fresh.forEach((id) => dissolvingSettleRef.current.add(id));
      spawnDustForSelectors(fresh.map((id) => `[data-settle-id="${id}"]`));
      setDissolvingSettleIds(new Set(dissolvingSettleRef.current));

      setTimeout(() => {
        const idSet = new Set(fresh);
        setSettlements((prev) => prev.filter((s) => !idSet.has(s.id)));
        fresh.forEach((id) => dissolvingSettleRef.current.delete(id));
        setDissolvingSettleIds(new Set(dissolvingSettleRef.current));
      }, 540);
    },
    [spawnDustForSelectors]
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

      const forceFast = sorted.length >= 3;
      const area = cfg.alertArea || { browser: true, system: true };
      const showBrowser = Boolean(area.browser);
      const showSystem = Boolean(area.system);

      if (cfg.sound) playAlertTone(cfg.soundVolume);

      const voiceEntries = [];
      for (const { boss, minutesLeft } of sorted) {
        const { line1, line2 } = buildAlertLines(boss, minutesLeft, cfg.alertContent);
        const isSpawnAlert = minutesLeft === 0;

        if (cfg.alertContent !== 'off') {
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
        }

        if (showBrowser) {
          pushFallbackToast(line1, line2, {
            bossId: boss.id || null,
            isSpawnAlert
          });
        }

        if (showSystem && 'Notification' in window && Notification.permission === 'granted') {
          try {
            const notif = new Notification('BOSS TIME', {
              body: [line1, line2].filter(Boolean).join('\n'),
              icon: iconSrc,
              silent: Boolean(cfg.sound || cfg.voice)
            });
            scheduleNotifAutoClose(notif, isSpawnAlert);
          } catch (_) {}
        }
      }

      if (voiceEntries.length > 0) {
        enqueueBossVoiceBatch(voiceEntries, cfg.voice);
      }
    },
    [iconSrc, pushFallbackToast, scheduleNotifAutoClose]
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

      const area = cfg.alertArea || { browser: true, system: true };

      if (cfg.sound) playAlertTone(cfg.soundVolume);

      if (cfg.alertContent !== 'off') {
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
      }

      if (area.browser) {
        pushFallbackToast(line1, line2, {
          title: 'BOSS TIME · 보스등장 대기 알림',
          isSpawnAlert: false
        });
      }

      if (area.system && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const notif = new Notification('BOSS TIME · 보스등장 대기 알림', {
            body: [line1, line2].filter(Boolean).join('\n'),
            icon: iconSrc,
            silent: Boolean(cfg.sound || cfg.voice)
          });
          scheduleNotifAutoClose(notif, false);
        } catch (_) {}
      }
    },
    [iconSrc, pushFallbackToast, scheduleNotifAutoClose]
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

        const preMs = (Number(cfg.preAlertSec) || 0) * 1000;
        const alertDiff = diff - preMs;

        [5, 3, 2, 1, 0].forEach((m) => {
          if (!cfg.alertMins[m] || nextAlerted[m]) return;
          const hit =
            m === 0
              ? alertDiff <= 0 && alertDiff > -10000
              : alertDiff <= m * MIN && alertDiff > (m - 0.15) * MIN;
          if (hit) {
            nextAlerted = { ...nextAlerted, [m]: true };
            bossMutated = true;
            // Hidden world bosses or muted bosses keep running their schedule, but suppress alerts
            if ((!b.isWorldBoss || showWorldBossesRef.current) && !b.muted) {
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
                settled: false,
                bids: []
              });
            });
            nextItems = [];
            nextExpanded = false;
            bossMutated = true;
          }

          // Auto-click Miss if 5+ minutes elapsed after spawn without Cut/Miss input
          if (currentNow - nextSpawnAt >= 5 * MIN) {
            if (b.fixedSpawnTimes && String(b.fixedSpawnTimes).trim()) {
              const nextFixed = computeNextFixedSpawnAt(
                b.fixedSpawnTimes,
                b.fixedSpawnDays,
                currentNow
              );
              if (nextFixed) {
                nextLastCutAt = nextSpawnAt;
                nextSpawnAt = nextFixed;
                nextMissCount += 1;
              }
            } else {
              const respawnMs = Math.max(1, Number(b.respawnMin) || 60) * MIN;
              let guard = 0;
              while (currentNow - nextSpawnAt >= 5 * MIN && guard < 100) {
                nextLastCutAt = nextSpawnAt;
                nextSpawnAt += respawnMs;
                nextMissCount += 1;
                guard += 1;
              }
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
          lastAction: nextAutoMissedAt === currentNow ? 'miss' : b.lastAction,
          alerted: nextAlerted,
          actionLocked: nextLocked,
          items: nextItems,
          expanded: nextExpanded
        };
      });

      // Background auto-sort: 1 min idle OR nearest upcoming boss >= 5 min left (with 5s post-click grace)
      // On re-sort, automatically re-enable locked Cut/Miss buttons and clear selected cut/miss mark
      let finalBosses = updatedBosses;
      if (!isEditingInsideCard() && updatedBosses.length > 0) {
        const idleMs = currentNow - lastInteractionRef.current;
        const nearestRemain = Math.min(...updatedBosses.map((b) => b.nextSpawnAt - currentNow));
        const shouldAutoSort = idleMs >= 60000 || (nearestRemain >= 5 * MIN && idleMs >= 5000);
        if (shouldAutoSort) {
          const beforeIds = updatedBosses.map((b) => b.id).join(',');
          const anyLocked = updatedBosses.some((b) => b.actionLocked || b.lastAction);
          const sorted = [...updatedBosses].sort((a, b) => a.nextSpawnAt - b.nextSpawnAt);
          const orderChanged = beforeIds !== sorted.map((b) => b.id).join(',');
          if (orderChanged || anyLocked) {
            finalBosses = sorted.map((b) =>
              b.actionLocked || b.lastAction ? { ...b, actionLocked: false, lastAction: null } : b
            );
            changed = true;
          }
        }
      }

      const inDnd = isInDoNotDisturb(currentNow, cfg);

      // Check Delay Alert (보스등장 대기 알림):
      // Fires strictly ONCE for the single earliest upcoming boss per waiting window (suppressed in DND)
      const thresholdMin = Number(cfg.delayAlertMin) || 0;
      const alertPool = (
        showWorldBossesRef.current ? finalBosses : finalBosses.filter((b) => !b.isWorldBoss)
      ).filter((b) => !b.muted && b.nextSpawnAt > currentNow);
      if (inDnd || thresholdMin <= 0 || alertPool.length === 0) {
        lastDelayAlertKeyRef.current = null;
      } else {
        const thresholdMs = thresholdMin * MIN;
        const hasSoonBoss = alertPool.some((b) => b.nextSpawnAt - currentNow < thresholdMs);
        if (hasSoonBoss) {
          lastDelayAlertKeyRef.current = null;
        } else {
          const earliest = alertPool.reduce((best, b) => {
            if (!best) return b;
            if (b.nextSpawnAt !== best.nextSpawnAt) {
              return b.nextSpawnAt < best.nextSpawnAt ? b : best;
            }
            const ra = GRADE_META[b.grade]?.rank || 0;
            const rb = GRADE_META[best.grade]?.rank || 0;
            if (ra !== rb) return ra > rb ? b : best;
            return (b.name || '').localeCompare(best.name || '', 'ko') < 0 ? b : best;
          }, null);

          if (earliest) {
            const delayKey = `${thresholdMin}:${earliest.nextSpawnAt}`;
            if (lastDelayAlertKeyRef.current !== delayKey) {
              lastDelayAlertKeyRef.current = delayKey;
              triggerDelayNotification(earliest, thresholdMin, currentNow);
            }
          }
        }
      }

      if (triggeredAlerts.length > 0 && !inDnd) {
        triggerBossAlertsBatch(triggeredAlerts);
      }

      if (changed) setBosses(finalBosses);

      // Auto-delete newly added Schedule boss cards untouched for 5+ min OR expired Event bosses
      const expiredBossIds = [];
      const todayIso = formatDateISO(currentNow);
      if (!isEditingInsideCard()) {
        finalBosses.forEach((b) => {
          if (b.id === editingBossIdRef.current || dissolvingBossRef.current.has(b.id)) return;
          const isExpiredEvent = Boolean(
            b.category === 'event' && b.eventEndDate && todayIso > b.eventEndDate
          );
          const isUntouchedNew = Boolean(
            b.isNewManual &&
              b.name === '새 보스' &&
              !(b.region || '').trim() &&
              b.isGradeUnset &&
              b.items.length === 0 &&
              b.modalClosedAt &&
              currentNow - b.modalClosedAt >= 5 * MIN
          );
          if (isExpiredEvent || isUntouchedNew) {
            expiredBossIds.push(b.id);
          }
        });
      }
      if (expiredBossIds.length > 0) {
        dissolveAndDeleteBosses(expiredBossIds);
      }

      // Auto-delete manually added empty settlement cards untouched for 5+ minutes
      const expiredManualIds = [];
      if (!isEditingInsideCard()) {
        settlementsRef.current.forEach((s) => {
          if (
            s.isManual &&
            !dissolvingSettleRef.current.has(s.id) &&
            !(s.bossName || '').trim() &&
            !(s.itemName || '').trim() &&
            !s.amount &&
            !(s.memo || '').trim() &&
            currentNow - (s.createdAt || s.killTime) >= 5 * MIN
          ) {
            expiredManualIds.push(s.id);
          }
        });
      }
      if (expiredManualIds.length > 0) {
        dissolveAndDeleteSettlements(expiredManualIds);
      }

      if (transferredRecords.length > 0) {
        setSettlements((prev) => [...transferredRecords, ...prev]);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [
    triggerBossAlertsBatch,
    triggerDelayNotification,
    dissolveAndDeleteBosses,
    dissolveAndDeleteSettlements
  ]);

  // Schedule Actions
  const handleResetAll = useCallback(() => {
    touchInteraction();
    const [sh, sm] = serverOpenTime.split(':').map(Number);
    const base = new Date();
    base.setHours(sh, sm, 0, 0);
    const openMs = base.getTime();

    setBosses((prev) =>
      prev
        .map((b) => {
          const fixedNext =
            b.fixedSpawnTimes && String(b.fixedSpawnTimes).trim()
              ? computeNextFixedSpawnAt(b.fixedSpawnTimes, b.fixedSpawnDays, Date.now())
              : null;
          return {
            ...b,
            lastCutAt: openMs,
            nextSpawnAt: fixedNext || openMs + b.initialDelayMin * MIN,
            actionLocked: false,
            lastAction: null,
            missCount: 0,
            alerted: {}
          };
        })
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

  const handleToggleMuteBoss = useCallback(
    (id) => {
      touchInteraction();
      setBosses((prev) => prev.map((b) => (b.id === id ? { ...b, muted: !b.muted } : b)));
    },
    [touchInteraction]
  );

  const handleUpdateRegion = useCallback(
    (id, region) => {
      touchInteraction();
      setBosses((prev) =>
        prev.map((b) =>
          b.id === id
            ? { ...b, region, isNewManual: region.trim() ? false : b.isNewManual }
            : b
        )
      );
    },
    [touchInteraction]
  );

  const recordRecentCutBoss = useCallback((id) => {
    const target = bossesRef.current.find((b) => b.id === id);
    if (!target || !target.name) return;
    setRecentCutBosses((prev) => {
      const filtered = prev.filter((b) => b.name !== target.name);
      return [
        {
          id: target.id,
          name: target.name,
          grade: target.grade,
          prob: target.prob,
          cutAt: Date.now()
        },
        ...filtered
      ];
    });
  }, []);

  const handleCut = useCallback(
    (id) => {
      touchInteraction();
      dismissSpawnToastsForBoss(id);
      recordRecentCutBoss(id);
      const t = Date.now();
      setBosses((prev) =>
        prev.map((b) => {
          if (b.id !== id || b.actionLocked) return b;
          const fixedNext =
            b.fixedSpawnTimes && String(b.fixedSpawnTimes).trim()
              ? computeNextFixedSpawnAt(b.fixedSpawnTimes, b.fixedSpawnDays, t + 60 * 1000)
              : null;
          return {
            ...b,
            lastCutAt: t,
            nextSpawnAt: fixedNext || t + b.respawnMin * MIN,
            actionLocked: true,
            lastAction: 'cut',
            missCount: 0,
            alerted: {}
          };
        })
      );
    },
    [touchInteraction, dismissSpawnToastsForBoss, recordRecentCutBoss]
  );

  const handleMiss = useCallback(
    (id) => {
      touchInteraction();
      dismissSpawnToastsForBoss(id);
      setBosses((prev) =>
        prev.map((b) => {
          if (b.id !== id || b.actionLocked) return b;
          const missedSpawnAt = b.nextSpawnAt || (b.lastCutAt || Date.now()) + b.respawnMin * MIN;
          const fixedNext =
            b.fixedSpawnTimes && String(b.fixedSpawnTimes).trim()
              ? computeNextFixedSpawnAt(
                  b.fixedSpawnTimes,
                  b.fixedSpawnDays,
                  Math.max(Date.now(), missedSpawnAt) + 60 * 1000
                )
              : null;
          return {
            ...b,
            lastCutAt: missedSpawnAt,
            nextSpawnAt: fixedNext || missedSpawnAt + b.respawnMin * MIN,
            actionLocked: true,
            lastAction: 'miss',
            missCount: (b.missCount || 0) + 1,
            alerted: {}
          };
        })
      );
    },
    [touchInteraction, dismissSpawnToastsForBoss]
  );

  const handleDirectTime = useCallback(
    (id, ms, asCut = false) => {
      touchInteraction();
      recordRecentCutBoss(id);
      if (asCut) dismissSpawnToastsForBoss(id);
      setBosses((prev) =>
        prev.map((b) =>
          b.id === id
            ? {
                ...b,
                lastCutAt: ms,
                nextSpawnAt: ms + b.respawnMin * MIN,
                actionLocked: asCut ? true : false,
                lastAction: asCut ? 'cut' : null,
                missCount: 0,
                alerted: {}
              }
            : b
        )
      );
    },
    [touchInteraction, recordRecentCutBoss, dismissSpawnToastsForBoss]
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
    const newId = `b_${t}`;
    setBosses((prev) => [
      ...prev,
      {
        id: newId,
        region: '',
        name: '새 보스',
        prob: 100,
        grade: '',
        category: 'mainland',
        isWorldBoss: false,
        isGradeUnset: true,
        isNewManual: true,
        createdAt: t,
        modalClosedAt: null,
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
    return newId;
  }, [touchInteraction]);

  const handleCloseBossModal = useCallback(() => {
    const closingId = editingBossIdRef.current;
    if (closingId) {
      setBosses((prev) =>
        prev.map((b) =>
          b.id === closingId && b.isNewManual && !b.modalClosedAt
            ? { ...b, modalClosedAt: Date.now() }
            : b
        )
      );
    }
    setEditingBossId(null);
  }, []);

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
      const now = Date.now();
      setBosses((prev) =>
        prev.map((b) => {
          if (b.id !== bossId) return b;
          const hasFixedTimes = Boolean(patch.fixedSpawnTimes && String(patch.fixedSpawnTimes).trim());
          const computedFixedNext = hasFixedTimes
            ? computeNextFixedSpawnAt(patch.fixedSpawnTimes, patch.fixedSpawnDays, now)
            : null;
          const modified =
            (patch.name && patch.name !== '새 보스') ||
            !patch.isGradeUnset ||
            (patch.category && patch.category !== 'mainland') ||
            hasFixedTimes ||
            patch.prob !== 100 ||
            patch.initialDelayMin !== 0 ||
            patch.respawnMin !== 240;
          return {
            ...b,
            ...patch,
            nextSpawnAt: computedFixedNext || b.nextSpawnAt,
            alerted: computedFixedNext ? {} : b.alerted,
            actionLocked: computedFixedNext ? false : b.actionLocked,
            isNewManual: modified ? false : b.isNewManual,
            modalClosedAt: !modified && b.isNewManual ? now : b.modalClosedAt
          };
        })
      );
      setEditingBossId(null);
    },
    [touchInteraction]
  );

  const handleDeleteBoss = useCallback(
    (bossId) => {
      touchInteraction();
      setEditingBossId(null);
      dissolveAndDeleteBosses([bossId]);
    },
    [touchInteraction, dissolveAndDeleteBosses]
  );

  // Settlement Manual Add / Edit / Delete
  const handleAddEmptySettlement = useCallback(() => {
    const t = Date.now();
    const newId = `s_manual_${t}_${Math.random().toString(36).slice(2, 5)}`;
    setSettlements((prev) => [
      {
        id: newId,
        killTime: t,
        createdAt: t,
        bossName: '',
        prob: 100,
        bossStage: 'normal',
        grade: 'heroic',
        itemName: '',
        amount: 0,
        memo: '',
        settled: false,
        bids: [],
        isManual: true
      },
      ...prev
    ]);
    return newId;
  }, []);

  const handleUpdateSettlementBossName = useCallback((id, bossName) => {
    const trimmed = bossName.trim();
    const matched = bossesRef.current.find(
      (b) => b.name.toLowerCase() === trimmed.toLowerCase()
    );
    setSettlements((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              bossName: trimmed,
              grade: matched ? matched.grade : s.grade,
              prob: matched ? matched.prob : s.prob
            }
          : s
      )
    );
  }, []);

  const handleUpdateSettlementItemName = useCallback((id, itemName) => {
    const trimmed = itemName.trim();
    setSettlements((prev) =>
      prev.map((s) => (s.id === id ? { ...s, itemName: trimmed } : s))
    );
  }, []);

  const handleConfirmSettlementModal = useCallback((id, payload) => {
    const nextBoss = (payload?.bossName || '').trim();
    const nextItem = (payload?.itemName || '').trim();
    const matched = nextBoss
      ? bossesRef.current.find((b) => b.name.toLowerCase() === nextBoss.toLowerCase())
      : null;
    setSettlements((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              bossName: nextBoss,
              itemName: nextItem,
              grade: matched ? matched.grade : s.grade,
              prob: matched ? matched.prob : s.prob
            }
          : s
      )
    );
    setEditingSettlementId(null);
  }, []);

  const handleDeleteSettlement = useCallback(
    (id) => {
      setEditingSettlementId(null);
      dissolveAndDeleteSettlements([id]);
    },
    [dissolveAndDeleteSettlements]
  );

  // Settlement Bidding (Auth-ready ownerId check so only creator can edit their bid)
  const handleToggleBidDrawer = useCallback((settlementId) => {
    setExpandedBidIds((prev) => {
      const next = new Set(prev);
      if (next.has(settlementId)) next.delete(settlementId);
      else next.add(settlementId);
      return next;
    });
  }, []);

  const handleOpenBidModal = useCallback((settlementId, bidId = null, anchorRect = null) => {
    setBiddingModalRefState({ settlementId, bidId, anchorRect });
  }, []);

  const handleSaveSettlementBid = useCallback(
    (settlementId, { bidId, bidderName, price }) => {
      const now = Date.now();
      setSettlements((prev) =>
        prev.map((s) => {
          if (s.id !== settlementId || s.bidLocked || s.settled) return s;
          const prevBids = Array.isArray(s.bids) ? s.bids : [];
          if (bidId) {
            // Only the original bidder (matching currentUser.id) may edit the bid price
            return {
              ...s,
              goldWinner: '',
              bids: prevBids.map((b) =>
                b.id === bidId && b.ownerId === currentUser.id
                  ? { ...b, price, createdAt: now, updatedAt: now }
                  : b
              )
            };
          }
          const newBid = {
            id: `bid_${now}_${Math.random().toString(36).slice(2, 6)}`,
            ownerId: currentUser.id,
            bidderName,
            price,
            createdAt: now
          };
          return {
            ...s,
            goldWinner: '',
            firstBidAt: s.firstBidAt || (prevBids.length > 0 ? prevBids[0].createdAt : now),
            bids: [...prevBids, newBid]
          };
        })
      );
      setExpandedBidIds((prev) => {
        const next = new Set(prev);
        next.add(settlementId);
        return next;
      });
      setBiddingModalRefState(null);
    },
    [currentUser]
  );

  const handleDeleteSettlementBid = useCallback(
    (settlementId, bidId) => {
      setSettlements((prev) =>
        prev.map((s) => {
          if (s.id !== settlementId || s.bidLocked || s.settled) return s;
          const prevBids = Array.isArray(s.bids) ? s.bids : [];
          const nextBids = prevBids.filter((b) => !(b.id === bidId && b.ownerId === currentUser.id));
          return {
            ...s,
            goldWinner: '',
            firstBidAt:
              nextBids.length === 0
                ? null
                : s.firstBidAt || Math.min(...nextBids.map((b) => b.createdAt || Date.now())),
            bids: nextBids
          };
        })
      );
      setBiddingModalRefState(null);
    },
    [currentUser]
  );

  // Monarch-only finalization: clicking '유력' -> '입찰' locks the winning bid permanently
  const handleFinalizeBidByMonarch = useCallback(
    (settlementId, bidderName) => {
      if (currentUser?.role !== 'monarch' || !bidderName) return;
      setSettlements((prev) =>
        prev.map((s) =>
          s.id === settlementId && !s.settled && !s.bidLocked
            ? {
                ...s,
                goldWinner: bidderName,
                bidLocked: true
              }
            : s
        )
      );
    },
    [currentUser]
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

  // Server selection & subscription extra server handlers
  const persistServerState = useCallback((next) => {
    try {
      localStorage.setItem(SERVER_STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
  }, []);

  const handleSelectPrimaryServer = useCallback(
    (primaryObj) => {
      setServerState((prev) => {
        const next = {
          ...prev,
          primary: { emblem: prev.primary?.emblem || 'house', ...primaryObj },
          activeId: 'primary'
        };
        persistServerState(next);
        return next;
      });
    },
    [persistServerState]
  );

  const handleUpdatePrimaryEmblem = useCallback(
    (emblem) => {
      setServerState((prev) => {
        const next = {
          ...prev,
          primary: { ...prev.primary, emblem }
        };
        persistServerState(next);
        return next;
      });
    },
    [persistServerState]
  );

  const handleUpdateExtraEmblem = useCallback(
    (serverId, emblem) => {
      setServerState((prev) => {
        const next = {
          ...prev,
          extras: prev.extras.map((x) => (x.id === serverId ? { ...x, emblem } : x))
        };
        persistServerState(next);
        return next;
      });
    },
    [persistServerState]
  );

  const handleSelectActiveServer = useCallback(
    (serverId) => {
      setEditingBossId(null);
      setBossesByServer((prev) => {
        if (prev[serverId]) return prev;
        return {
          ...prev,
          [serverId]: createInitialBosses(Date.now()).sort((a, b) => a.nextSpawnAt - b.nextSpawnAt)
        };
      });
      setServerState((prev) => {
        const next = { ...prev, activeId: serverId };
        persistServerState(next);
        return next;
      });
    },
    [persistServerState]
  );

  const handleAddExtraServer = useCallback(
    ({ world, num, emblem }) => {
      const freshId = `srv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      let addedNew = false;
      setServerState((prev) => {
        if (prev.primary?.world === world && prev.primary?.num === num) {
          const next = {
            ...prev,
            primary: { ...prev.primary, emblem: emblem || prev.primary.emblem || 'house' },
            activeId: 'primary'
          };
          persistServerState(next);
          return next;
        }
        const existing = prev.extras.find((x) => x.world === world && x.num === num);
        if (existing) {
          const next = {
            ...prev,
            extras: prev.extras.map((x) => (x.id === existing.id ? { ...x, emblem } : x)),
            activeId: existing.id
          };
          persistServerState(next);
          return next;
        }
        addedNew = true;
        const newSrv = {
          id: freshId,
          world,
          num,
          emblem: emblem || 'house',
          label: `${world} ${num}`
        };
        const next = {
          ...prev,
          extras: [...prev.extras, newSrv],
          activeId: newSrv.id
        };
        persistServerState(next);
        return next;
      });
      setBossesByServer((prev) => {
        if (!addedNew && prev[freshId]) return prev;
        return {
          ...prev,
          [freshId]: createInitialBosses(Date.now()).sort((a, b) => a.nextSpawnAt - b.nextSpawnAt)
        };
      });
    },
    [persistServerState]
  );

  const handleRemoveExtraServer = useCallback(
    (serverId) => {
      setServerState((prev) => {
        const nextExtras = prev.extras.filter((x) => x.id !== serverId);
        const next = {
          ...prev,
          extras: nextExtras,
          activeId: prev.activeId === serverId ? 'primary' : prev.activeId
        };
        persistServerState(next);
        return next;
      });
      setBossesByServer((prev) => {
        if (!prev[serverId]) return prev;
        const next = { ...prev };
        delete next[serverId];
        return next;
      });
    },
    [persistServerState]
  );

  const persistSubState = useCallback((next) => {
    try {
      localStorage.setItem(SUB_STATE_STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(SUB_BONUS_STORAGE_KEY, String(next.availableGachaDays));
    } catch (_) {}
  }, []);

  const handleGrantSubscriptionDays = useCallback(
    (days) => {
      const add = Number(days) || 0;
      if (add <= 0) return;
      setSubState((prev) => {
        const next = {
          ...prev,
          availableGachaDays: prev.availableGachaDays + add
        };
        persistSubState(next);
        return next;
      });
    },
    [persistSubState]
  );

  const handleUseGachaSubDays = useCallback(() => {
    setSubState((prev) => {
      if (prev.availableGachaDays <= 0) return prev;
      const next = {
        remainingDays: prev.remainingDays + prev.availableGachaDays,
        availableGachaDays: 0,
        usedGachaDays: prev.usedGachaDays + prev.availableGachaDays
      };
      persistSubState(next);
      return next;
    });
  }, [persistSubState]);

  const handlePickGachaCard = useCallback(
    (slotIdx) => {
      const drawnAt = Date.now();
      const ownerName = currentUser?.name || '내캐릭';
      let pickedCard = null;

      setGachaRound((prev) => {
        if (prev.pickedSlot !== null) return prev;
        const nextCards = prev.cards.map((c, idx) =>
          idx === slotIdx ? { ...c, drawnAt, drawnBy: ownerName } : c
        );
        pickedCard = nextCards[slotIdx];
        const banner = pickedCard?.reward
          ? {
              grade: pickedCard.grade,
              itemName: pickedCard.item?.n || '',
              rewardLabel:
                settingsRef.current?.lang === 'en'
                  ? pickedCard.reward.labelEn
                  : pickedCard.reward.labelKo
            }
          : null;
        const next = {
          ...prev,
          cards: nextCards,
          pickedSlot: slotIdx,
          revealAll: false,
          lastRewardBanner: banner
        };
        try {
          localStorage.setItem(GACHA_ROUND_STORAGE_KEY, JSON.stringify(next));
        } catch (_) {}
        return next;
      });

      if (pickedCard) {
        if (pickedCard.reward) {
          handleGrantSubscriptionDays(pickedCard.reward.days);
        }
        setGachaHistory((prev) => {
          const next = [pickedCard, ...prev.filter((c) => c.uid !== pickedCard.uid)].slice(0, 24);
          try {
            localStorage.setItem(GACHA_HISTORY_STORAGE_KEY, JSON.stringify(next));
          } catch (_) {}
          return next;
        });

        clearTimeout(gachaRevealTimerRef.current);
        gachaRevealTimerRef.current = setTimeout(() => {
          setGachaRound((prev) => {
            if (prev.pickedSlot !== slotIdx || prev.revealAll) return prev;
            const next = { ...prev, revealAll: true };
            try {
              localStorage.setItem(GACHA_ROUND_STORAGE_KEY, JSON.stringify(next));
            } catch (_) {}
            return next;
          });
        }, 640);
      }
    },
    [currentUser, handleGrantSubscriptionDays]
  );

  const handleResetGachaTest = useCallback(() => {
    clearTimeout(gachaRevealTimerRef.current);
    const fresh = createFreshGachaRound(getGachaCycleKey(Date.now()));
    try {
      localStorage.setItem(GACHA_ROUND_STORAGE_KEY, JSON.stringify(fresh));
    } catch (_) {}
    setGachaRound(fresh);
  }, []);

  const handleOpenShowcase = useCallback((card, originRect = null) => {
    if (!card) return;
    setShowcaseState({
      open: true,
      card,
      originRect: originRect
        ? {
            left: originRect.left,
            top: originRect.top,
            width: originRect.width,
            height: originRect.height
          }
        : null
    });
  }, []);

  const latestDrawnCard = gachaHistory[0] || null;
  const latestDrawnIcon = useMemo(
    () => (latestDrawnCard?.item ? getItemIconUrls(latestDrawnCard.item) : null),
    [latestDrawnCard]
  );

  const activeServer = useMemo(() => {
    if (serverState.activeId !== 'primary') {
      const found = serverState.extras.find((x) => x.id === serverState.activeId);
      if (found) return found;
    }
    return serverState.primary;
  }, [serverState]);

  const lang = settings.lang || 'ko';
  const t = useT(lang);

  const baseVisibleBosses = useMemo(
    () => (showWorldBosses ? bosses : bosses.filter((b) => !b.isWorldBoss)),
    [bosses, showWorldBosses]
  );

  // Item #5: Do not hide cards on Schedule boss filter — keep full list and highlight matches instead
  const visibleBosses = baseVisibleBosses;

  const editingBoss = useMemo(
    () => bosses.find((b) => b.id === editingBossId) || null,
    [bosses, editingBossId]
  );

  const editingSettlement = useMemo(
    () => settlements.find((s) => s.id === editingSettlementId) || null,
    [settlements, editingSettlementId]
  );

  const biddingModalTarget = useMemo(() => {
    if (!biddingModalRefState?.settlementId) return null;
    const item = settlements.find((s) => s.id === biddingModalRefState.settlementId);
    if (!item) return null;
    const bid = biddingModalRefState.bidId
      ? (item.bids || []).find((b) => b.id === biddingModalRefState.bidId) || null
      : null;
    return { item, bid, anchorRect: biddingModalRefState.anchorRect || null };
  }, [settlements, biddingModalRefState]);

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
          <div className="top-nav-inner" ref={topNavInnerRef}>
            <div
              className={`top-nav-left${navCrowd.hideLeft ? ' is-crowded-out' : ''}`}
              ref={topNavLeftRef}
            >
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
            <nav className="nav-tabs" role="tablist" ref={navTabsRef}>
              <div
                ref={navPresenceRef}
                className={`nav-presence-anchor${navCrowd.hidePresence ? ' is-crowded-out' : ''}`}
              >
                <PresenceTicker users={presenceUsers} />
              </div>
              <button
                type="button"
                role="tab"
                className={`nav-tab${activeTab === 'schedule' ? ' active' : ''}`}
                onClick={() => setActiveTab('schedule')}
              >
                {t.navSchedule}
              </button>
              <button
                type="button"
                role="tab"
                className={`nav-tab${activeTab === 'settlement' ? ' active' : ''}`}
                onClick={() => setActiveTab('settlement')}
              >
                {t.navSettlement}
                <span className="nav-badge tabular">{pendingBadgeCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                className={`nav-tab${activeTab === 'gacha' ? ' active' : ''}`}
                onClick={() => setActiveTab('gacha')}
              >
                {t.navGacha}
              </button>
              <button
                type="button"
                role="tab"
                className={`nav-tab${activeTab === 'settings' ? ' active' : ''}`}
                onClick={() => setActiveTab('settings')}
              >
                {t.navSettings}
              </button>
            </nav>
            <div className="top-nav-right">
              {latestDrawnCard && (
                <button
                  type="button"
                  className={`nav-mini-card-btn grade-${latestDrawnCard.grade}`}
                  title={`${latestDrawnCard.item?.n || '운세 카드'} · 클릭하여 3D 보기`}
                  onClick={(e) =>
                    handleOpenShowcase(latestDrawnCard, e.currentTarget.getBoundingClientRect())
                  }
                >
                  {latestDrawnIcon?.primary && (
                    <img
                      src={latestDrawnIcon.primary}
                      alt={latestDrawnCard.item?.n || ''}
                      onError={(e) => {
                        if (
                          latestDrawnIcon.fallback &&
                          e.currentTarget.src !== latestDrawnIcon.fallback
                        ) {
                          e.currentTarget.src = latestDrawnIcon.fallback;
                        }
                      }}
                    />
                  )}
                </button>
              )}
              <div
                ref={modeSegRef}
                className={`mode-seg${navCrowd.hideMode ? ' is-crowded-out' : ''}`}
                role="group"
                aria-label="화면 모드 전환"
              >
                <button
                  type="button"
                  className={`mode-seg-btn${viewMode === 'min' ? ' active' : ''}`}
                  title="미니 모드"
                  onClick={() => setViewMode('min')}
                >
                  MIN
                </button>
                <button
                  type="button"
                  className={`mode-seg-btn${viewMode === 'max' ? ' active' : ''}`}
                  title="라지 모드"
                  onClick={() => setViewMode('max')}
                >
                  MAX
                </button>
              </div>
              <button
                type="button"
                className={`live-clock clickable tabular${subDockOpen ? ' is-open' : ''}`}
                ref={liveClockRef}
                title={lang === 'en' ? 'Subscription Info' : '구독 정보 보기'}
                onClick={() => setSubDockOpen((v) => !v)}
              >
                {formatHMS(nowMs)}
              </button>
            </div>
          </div>
        </header>

        {activeTab === 'schedule' && (
          <ServerOpenBar
            lang={lang}
            serverOpenTime={serverOpenTime}
            onChangeServerTime={setServerOpenTime}
            onResetAll={handleResetAll}
            showWorldBosses={showWorldBosses}
            onToggleWorldBosses={() => setShowWorldBosses((v) => !v)}
            bossFilter={scheduleBossFilter}
            onChangeBossFilter={setScheduleBossFilter}
            filterBossPool={baseVisibleBosses}
            primaryServer={serverState.primary}
            extraServers={serverState.extras}
            activeServerId={serverState.activeId}
            onSelectServer={handleSelectActiveServer}
            onOpenServerModal={() => setServerModalOpen(true)}
          />
        )}

        {activeTab === 'settlement' && (
          <SettlementFilterBar
            settlements={settlements}
            filters={filters}
            selectedServer={activeServer}
            lang={lang}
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
                dissolvingIds={dissolvingBossIds}
                nowMs={nowMs}
                lang={lang}
                selectedServer={activeServer}
                activeServerId={activeServerId}
                bossFilter={scheduleBossFilter}
                paneRef={paneRef}
                onToggleExpand={handleToggleExpand}
                onToggleMute={handleToggleMuteBoss}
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
                dissolvingIds={dissolvingSettleIds}
                expandedBidIds={expandedBidIds}
                currentUser={currentUser}
                recentCutBosses={recentCutBosses}
                selectedServer={activeServer}
                lang={lang}
                nowMs={nowMs}
                viewMode={viewMode}
                paneRef={paneRef}
                onAddEmptySettlement={handleAddEmptySettlement}
                onUpdateBossName={handleUpdateSettlementBossName}
                onUpdateItemName={handleUpdateSettlementItemName}
                onOpenEditModal={setEditingSettlementId}
                onOpenBidModal={handleOpenBidModal}
                onToggleBidDrawer={handleToggleBidDrawer}
                onFinalizeBid={handleFinalizeBidByMonarch}
                onUpdateMemo={(id, memo) =>
                  setSettlements((prev) => prev.map((s) => (s.id === id ? { ...s, memo } : s)))
                }
                onUpdateAmount={(id, amount) =>
                  setSettlements((prev) => prev.map((s) => (s.id === id ? { ...s, amount } : s)))
                }
                onSetWinner={(id, winner, isGoldTieWin = false) =>
                  setSettlements((prev) =>
                    prev.map((s) =>
                      s.id === id
                        ? {
                            ...s,
                            winner,
                            diceRolled: winner && winner !== '후보 없음' ? true : Boolean(s.diceRolled),
                            goldWinner: isGoldTieWin ? winner : s.goldWinner || ''
                          }
                        : s
                    )
                  )
                }
                onToggleSettled={(id) =>
                  setSettlements((prev) =>
                    prev.map((s) => (s.id === id ? { ...s, settled: !s.settled } : s))
                  )
                }
                onChangeBossStage={(id, bossStage) =>
                  setSettlements((prev) =>
                    prev.map((s) => (s.id === id && !s.settled ? { ...s, bossStage } : s))
                  )
                }
              />
            )}

            {activeTab === 'gacha' && (
              <GachaView
                lang={lang}
                nowMs={nowMs}
                selectedServer={activeServer}
                round={gachaRound}
                history={gachaHistory}
                subscriptionBonusDays={subState.availableGachaDays}
                onPickCard={handlePickGachaCard}
                onResetTest={handleResetGachaTest}
                onOpenShowcase={handleOpenShowcase}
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

      {/* Item #6: Top-Right Clock Click Subscription Glassmorphism Dock (same kebab expand/collapse motion as Settlement dock) */}
      <div
        ref={subDockRef}
        className={`sub-clock-dock${subDockOpen ? '' : ' dock-closed'}`}
      >
        <button
          type="button"
          className="kebab-btn sub-kebab-btn"
          title={lang === 'en' ? 'Toggle subscription panel' : '구독 정보 펼치기 / 접기'}
          aria-expanded={subDockOpen}
          onClick={() => setSubDockOpen((v) => !v)}
        >
          <span className="kebab-dot" />
          <span className="kebab-dot" />
          <span className="kebab-dot" />
        </button>

        <div className="sub-clock-panel">
          <div className="sub-clock-panel-inner">
            <div className="sub-metric-row">
              <span className="sub-metric-label">
                {lang === 'en' ? 'Remaining Subscription' : '남은 구독일'}
              </span>
              <span className="sub-metric-val tabular">
                {subState.remainingDays}
                {t.gachaDaysUnit}
              </span>
            </div>
            <div className="sub-metric-row">
              <span className="sub-metric-label">
                {lang === 'en' ? 'Available Gacha Sub Days' : '가챠로 얻어 사용가능한 구독일'}
              </span>
              <span className="sub-metric-val-group">
                <span className="sub-metric-val accent tabular">
                  +{subState.availableGachaDays}
                  {t.gachaDaysUnit}
                </span>
                {subState.availableGachaDays > 0 && (
                  <button
                    type="button"
                    className="sub-apply-btn"
                    onClick={handleUseGachaSubDays}
                  >
                    {lang === 'en' ? 'Apply' : '사용'}
                  </button>
                )}
              </span>
            </div>
            <div className="sub-metric-row">
              <span className="sub-metric-label">
                {lang === 'en' ? 'Used Gacha Sub Days' : '지금까지 가챠로 사용한 구독일'}
              </span>
              <span className="sub-metric-val muted tabular">
                {subState.usedGachaDays}
                {t.gachaDaysUnit}
              </span>
            </div>
          </div>
        </div>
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
        lang={lang}
        onConfirm={handleConfirmModal}
        onDelete={handleDeleteBoss}
        onClose={handleCloseBossModal}
      />

      <ServerSelectModal
        open={serverModalOpen}
        lang={lang}
        primaryServer={serverState.primary}
        extraServers={serverState.extras}
        activeServerId={serverState.activeId}
        onSelectPrimary={handleSelectPrimaryServer}
        onUpdatePrimaryEmblem={handleUpdatePrimaryEmblem}
        onSelectExtra={handleSelectActiveServer}
        onAddExtraServer={handleAddExtraServer}
        onUpdateExtraEmblem={handleUpdateExtraEmblem}
        onRemoveExtraServer={handleRemoveExtraServer}
        onClose={() => setServerModalOpen(false)}
      />

      <SettlementItemModal
        item={editingSettlement}
        recentCutBosses={recentCutBosses}
        onConfirm={handleConfirmSettlementModal}
        onDelete={handleDeleteSettlement}
        onClose={() => setEditingSettlementId(null)}
      />

      <SettlementBidModal
        target={biddingModalTarget}
        currentUser={currentUser}
        onConfirm={handleSaveSettlementBid}
        onDeleteBid={handleDeleteSettlementBid}
        onClose={() => setBiddingModalRefState(null)}
      />

      <DustDissolvePortal effects={dustEffects} onDone={handleDustEffectDone} />

      <GachaShowcaseModal
        open={showcaseState.open}
        initialCard={showcaseState.card}
        originRect={showcaseState.originRect}
        allCards={gachaHistory}
        lang={lang}
        selectedServer={activeServer}
        onClose={() => setShowcaseState((prev) => ({ ...prev, open: false }))}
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
