import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BossSettingsModal from './components/BossSettingsModal';
import CalendarView from './components/CalendarView';
import DoubleClickField from './components/DoubleClickField';
import DustDissolvePortal from './components/DustDissolvePortal';
import {
  GachaFlyToNavPortal,
  createStarterDrawnCards,
  generateThreeGachaCards,
  resolveCardForDirection
} from './components/GachaCardCore';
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
import TutorialModal from './components/TutorialModal';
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
  setFocusDucking,
  stopVoicePlayback
} from './utils/media';
import {
  MIN,
  computeNextFixedSpawnAt,
  formatDateISO,
  formatHMS,
  formatRemain,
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
const CLAN_BY_SERVER_STORAGE_KEY = 'boss_time_clan_by_server_v2';
const SERVER_STORAGE_KEY = 'boss_time_servers_v1';
const BOSSES_BY_SERVER_STORAGE_KEY = 'boss_time_schedules_v1';
const SUB_BONUS_STORAGE_KEY = 'boss_time_sub_bonus_v1';
const SUB_STATE_STORAGE_KEY = 'boss_time_subscription_v1';
const TUTORIAL_DISMISSED_KEY = 'boss_time_tutorial_dismissed_v1';
const SETTINGS_STORAGE_KEY = 'boss_time_settings_v2';
const GACHA_ROUND_STORAGE_KEY = 'boss_time_gacha_round_v2';
const GACHA_HISTORY_STORAGE_KEY = 'boss_time_gacha_history_v2';
const DAY_MS = 24 * 3600 * 1000;
const TRIAL_DAYS = 14;

const SUB_PLANS = [
  { id: 'sub_30', days: 30, labelKo: '30일', labelEn: '30d', price: 5000, origPrice: null, discount: null },
  { id: 'sub_90', days: 90, labelKo: '90일', labelEn: '90d', price: 14000, origPrice: 15000, discount: -1000 },
  { id: 'sub_180', days: 180, labelKo: '180일', labelEn: '180d', price: 25000, origPrice: 30000, discount: -5000 },
  { id: 'sub_365', days: 365, labelKo: '365일', labelEn: '365d', price: 49000, origPrice: 60000, discount: -11000 }
];

const SERVER_TICKET_PACKS = [
  { id: 'srv_1', count: 1, labelKo: '1개', labelEn: '1x', price: 1000, origPrice: null, discount: null },
  { id: 'srv_3', count: 3, labelKo: '3개', labelEn: '3x', price: 2500, origPrice: 3000, discount: -500 },
  { id: 'srv_6', count: 6, labelKo: '6개', labelEn: '6x', price: 4500, origPrice: 6000, discount: -1500 },
  { id: 'srv_10', count: 10, labelKo: '10개', labelEn: '10x', price: 7000, origPrice: 10000, discount: -3000 }
];

function loadInitialSubscription() {
  const now = Date.now();
  let legacyBonus = 0;
  try {
    const legacyRaw = localStorage.getItem(SUB_BONUS_STORAGE_KEY);
    const n = Number(legacyRaw);
    if (Number.isFinite(n) && n > 0) legacyBonus = Math.floor(n);
  } catch (_) {}

  // Item #1: First sign-up grants 14-day free trial subscription
  const fallback = {
    remainingDays: TRIAL_DAYS,
    expiresAt: now + TRIAL_DAYS * DAY_MS,
    trialGranted: true,
    availableGachaDays: legacyBonus,
    usedGachaDays: 0,
    serverTickets: 0
  };

  try {
    const raw = localStorage.getItem(SUB_STATE_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(SUB_STATE_STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const p = JSON.parse(raw);
    const days = Number.isFinite(Number(p.remainingDays))
      ? Math.max(0, Math.floor(Number(p.remainingDays)))
      : TRIAL_DAYS;
    const expiresAt = Number.isFinite(Number(p.expiresAt))
      ? Number(p.expiresAt)
      : now + days * DAY_MS;
    return {
      remainingDays: Math.max(0, Math.ceil((expiresAt - now) / DAY_MS)),
      expiresAt,
      trialGranted: p.trialGranted !== false,
      availableGachaDays: Number.isFinite(Number(p.availableGachaDays))
        ? Math.max(0, Math.floor(Number(p.availableGachaDays)))
        : legacyBonus,
      usedGachaDays: Number.isFinite(Number(p.usedGachaDays))
        ? Math.max(0, Math.floor(Number(p.usedGachaDays)))
        : 0,
      serverTickets: Number.isFinite(Number(p.serverTickets))
        ? Math.max(0, Math.floor(Number(p.serverTickets)))
        : 0
    };
  } catch (_) {
    return fallback;
  }
}

function loadShouldShowTutorial() {
  try {
    return localStorage.getItem(TUTORIAL_DISMISSED_KEY) !== '1';
  } catch (_) {
    return true;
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
    primary: {
      id: 'primary',
      world: '바츠',
      num: 1,
      emblem: 'house',
      exposed: true,
      label: '바츠 1'
    },
    extras: [],
    activeId: 'primary',
    favoriteId: 'primary'
  };
  try {
    const raw = localStorage.getItem(SERVER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const primary = parsed.primary?.world
      ? { emblem: 'house', exposed: true, ...parsed.primary }
      : fallback.primary;
    const extras = (Array.isArray(parsed.extras) ? parsed.extras : []).map((x) => ({
      exposed: true,
      ...x
    }));

    const allOwned = [primary, ...extras];
    const exposedOwned = allOwned.filter((s) => s.exposed !== false);
    if (exposedOwned.length === 0) primary.exposed = true;

    const favCandidate = parsed.favoriteId || 'primary';
    const favValid =
      (favCandidate === 'primary' && primary.exposed !== false) ||
      extras.some((x) => x.id === favCandidate && x.exposed !== false);
    const favId = favValid
      ? favCandidate
      : (exposedOwned[0]?.id || 'primary');

    return {
      primary,
      extras,
      activeId: favId,
      favoriteId: favId
    };
  } catch (_) {
    return fallback;
  }
}

function loadInitialBossesByServer(initSrv) {
  const now = Date.now();
  let savedMap = {};
  try {
    const raw = localStorage.getItem(BOSSES_BY_SERVER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') savedMap = parsed;
    }
  } catch (_) {}

  const map = {};
  const ensureKey = (sid) => {
    if (Array.isArray(savedMap[sid]) && savedMap[sid].length > 0) {
      map[sid] = [...savedMap[sid]].sort(compareBossSchedule);
    } else {
      map[sid] = createInitialBosses(now).sort(compareBossSchedule);
    }
  };
  ensureKey('primary');
  (initSrv?.extras || []).forEach((srv) => ensureKey(srv.id));
  // Preserve any other previously purchased server schedules even if hidden
  Object.keys(savedMap).forEach((sid) => {
    if (!map[sid] && Array.isArray(savedMap[sid]) && savedMap[sid].length > 0) {
      map[sid] = [...savedMap[sid]].sort(compareBossSchedule);
    }
  });
  return map;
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

function getServerClanKey(srv) {
  if (!srv || !srv.world) return '바츠_1';
  return `${srv.world}_${srv.num || 1}`;
}

function loadInitialClanNamesByServer(initSrv) {
  try {
    const rawV2 = localStorage.getItem(CLAN_BY_SERVER_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}

  // Migrate legacy single global clan/alliance names to the initial primary server key
  const map = {};
  try {
    const rawV1 = localStorage.getItem(CLAN_STORAGE_KEY);
    if (rawV1) {
      const p = JSON.parse(rawV1);
      const primaryKey = getServerClanKey(initSrv?.primary);
      map[primaryKey] = {
        clanName: typeof p.clanName === 'string' ? p.clanName : '',
        allianceName: typeof p.allianceName === 'string' ? p.allianceName : ''
      };
    }
  } catch (_) {}
  return map;
}

const DEFAULT_SETTINGS = {
  alertMins: { 0: true, 1: true, 2: false, 3: false, 5: true },
  preAlertSec: 0,
  delayAlertMin: 60,
  alertArea: { browser: true, system: false },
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
  focusDucking: true,
  fontSize: 'md',
  theme: 'dark',
  lang: 'ko'
};

function loadInitialSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        alertMins: { ...DEFAULT_SETTINGS.alertMins },
        alertArea: { ...DEFAULT_SETTINGS.alertArea }
      };
    }
    const p = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...p,
      alertMins: { ...DEFAULT_SETTINGS.alertMins, ...(p.alertMins || {}) },
      alertArea: { ...DEFAULT_SETTINGS.alertArea, ...(p.alertArea || {}) }
    };
  } catch (_) {
    return {
      ...DEFAULT_SETTINGS,
      alertMins: { ...DEFAULT_SETTINGS.alertMins },
      alertArea: { ...DEFAULT_SETTINGS.alertArea }
    };
  }
}

function compareBossSchedule(a, b) {
  if (a.nextSpawnAt !== b.nextSpawnAt) return a.nextSpawnAt - b.nextSpawnAt;
  const ra = GRADE_META[a.grade]?.rank || 0;
  const rb = GRADE_META[b.grade]?.rank || 0;
  if (rb !== ra) return rb - ra;
  return (a.name || '').localeCompare(b.name || '', 'ko');
}

function isEditingInsideCard() {
  const el = document.activeElement;
  return Boolean(
    el &&
      (el.closest('#scheduleList') || el.closest('#settlementList')) &&
      (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('schedule');
  const [scheduleSubTab, setScheduleSubTab] = useState('bosstime'); // 'bosstime' | 'calendar'
  const [tutorialOpen, setTutorialOpen] = useState(() => loadShouldShowTutorial());
  const [tutorialStepIdx, setTutorialStepIdx] = useState(0);
  const [viewMode, setViewMode] = useState('max');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [serverState, setServerState] = useState(() => loadInitialServers());
  const [serverOpenTimeByServer, setServerOpenTimeByServer] = useState({ primary: '05:00' });
  const [bossesByServer, setBossesByServer] = useState(() =>
    loadInitialBossesByServer(loadInitialServers())
  );
  const activeServerId = serverState.activeId || 'primary';
  const activeServerIdRef = useRef(activeServerId);
  activeServerIdRef.current = activeServerId;
  const serverStateRef = useRef(serverState);
  serverStateRef.current = serverState;
  const bossesByServerRef = useRef(bossesByServer);
  bossesByServerRef.current = bossesByServer;

  // Persist independent per-server boss schedules (cut times, respawns, custom bosses) even when hidden from Schedule bar
  useEffect(() => {
    try {
      localStorage.setItem(BOSSES_BY_SERVER_STORAGE_KEY, JSON.stringify(bossesByServer));
    } catch (_) {}
  }, [bossesByServer]);

  const bosses = useMemo(
    () => bossesByServer[activeServerId] || bossesByServer.primary || [],
    [bossesByServer, activeServerId]
  );

  const setBosses = useCallback((updater) => {
    const sid = activeServerIdRef.current || 'primary';
    setBossesByServer((prev) => {
      const cur =
        prev[sid] || createInitialBosses(Date.now()).sort(compareBossSchedule);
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
  const [settings, setSettings] = useState(() => loadInitialSettings());
  const [scheduleMenuOpen, setScheduleMenuOpen] = useState(false);
  const [scheduleBossFilter, setScheduleBossFilter] = useState('');
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [subState, setSubState] = useState(() => loadInitialSubscription());
  const [subDockPhase, setSubDockPhase] = useState('closed'); // 'closed' | 'open' | 'fading'
  const [subShopTab, setSubShopTab] = useState(null); // null | 'sub' | 'server'
  const [selectedSubPlan, setSelectedSubPlan] = useState(null);
  const [selectedServerPack, setSelectedServerPack] = useState(null);
  const [subPurchaseNotice, setSubPurchaseNotice] = useState('');
  const [gachaRound, setGachaRound] = useState(() => loadInitialGachaRound());
  const [gachaHistory, setGachaHistory] = useState(() =>
    loadInitialGachaHistory(DEFAULT_CURRENT_USER.name)
  );
  const [showcaseState, setShowcaseState] = useState({
    open: false,
    card: null,
    originRect: null
  });
  const [gachaFlight, setGachaFlight] = useState(null);
  const [deferredMiniCard, setDeferredMiniCard] = useState(null);
  const [miniCardPulse, setMiniCardPulse] = useState(false);
  const [filters, setFilters] = useState({ boss: '', item: '', participant: '' });
  const [dateStart, setDateStart] = useState(() => formatDateISO(Date.now() - 7 * 86400 * 1000));
  const [dateEnd, setDateEnd] = useState(() => formatDateISO(Date.now()));
  const [editingBossId, setEditingBossId] = useState(null);
  const [editingSettlementId, setEditingSettlementId] = useState(null);
  const [biddingModalRefState, setBiddingModalRefState] = useState(null); // { settlementId, bidId | null }
  const [expandedBidIds, setExpandedBidIds] = useState(() => new Set());
  const [currentUser] = useState(DEFAULT_CURRENT_USER);
  const [recentCutBosses, setRecentCutBosses] = useState([]);
  const [clanNamesByServer, setClanNamesByServer] = useState(() =>
    loadInitialClanNamesByServer(loadInitialServers())
  );
  const [showWorldBosses, setShowWorldBosses] = useState(false);
  const [showHiddenBosses, setShowHiddenBosses] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [localAway, setLocalAway] = useState(false);
  const [dissolvingBossIds, setDissolvingBossIds] = useState(() => new Set());
  const [dissolvingSettleIds, setDissolvingSettleIds] = useState(() => new Set());
  const [dustEffects, setDustEffects] = useState([]);

  const [isScrolling, setIsScrolling] = useState(false);
  const [scrollHover, setScrollHover] = useState(false);
  const [navCrowd, setNavCrowd] = useState({
    hideClan: false,
    hideTicker: false,
    tickerMaxW: 240,
    hideMiniCard: false,
    hideMode: false
  });

  const paneRef = useRef(null);
  const tutorialReturnTabRef = useRef(null);
  const topNavInnerRef = useRef(null);
  const topNavLeftRef = useRef(null);
  const clanGroupRef = useRef(null);
  const navTabsRef = useRef(null);
  const scheduleTabBtnRef = useRef(null);
  const scheduleSubmenuRef = useRef(null);
  const scheduleMenuTimerRef = useRef(null);
  const modeSegRef = useRef(null);
  const navMiniCardRef = useRef(null);
  const miniPulseTimerRef = useRef(null);
  const miniDeferSafetyRef = useRef(null);
  const gachaHistoryRef = useRef(gachaHistory);
  gachaHistoryRef.current = gachaHistory;
  const liveClockRef = useRef(null);
  const subDockRef = useRef(null);
  const subHoldTimerRef = useRef(null);
  const subFadeTimerRef = useRef(null);
  const subNoticeTimerRef = useRef(null);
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

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {}
  }, [settings]);

  const handleResetSettings = useCallback(() => {
    stopVoicePlayback();
    setFocusDucking(Boolean(DEFAULT_SETTINGS.focusDucking));
    const resetCopy = {
      ...DEFAULT_SETTINGS,
      alertMins: { ...DEFAULT_SETTINGS.alertMins },
      alertArea: { ...DEFAULT_SETTINGS.alertArea }
    };
    setSettings(resetCopy);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(resetCopy));
    } catch (_) {}
  }, []);

  // Schedule hover submenu: opens on hover without clicking, holds 1s while moving to sub-items,
  // and immediately fades out the moment pointer leaves the combined rect of [스케줄 + 보스 타임 + 캘린더]
  const handleScheduleHoverEnter = useCallback(() => {
    clearTimeout(scheduleMenuTimerRef.current);
    setScheduleMenuOpen(true);
  }, []);

  const handleScheduleTabLeave = useCallback(() => {
    clearTimeout(scheduleMenuTimerRef.current);
    scheduleMenuTimerRef.current = setTimeout(() => {
      setScheduleMenuOpen(false);
    }, 1000);
  }, []);

  useEffect(() => {
    if (!scheduleMenuOpen) return undefined;
    const isInsideCombinedBox = (x, y) => {
      const tbEl = scheduleTabBtnRef.current;
      const smEl = scheduleSubmenuRef.current;
      if (!tbEl || !smEl) return false;
      const tb = tbEl.getBoundingClientRect();
      const sm = smEl.getBoundingClientRect();
      const left = Math.min(tb.left, sm.left) - 4;
      const right = Math.max(tb.right, sm.right) + 4;
      const top = Math.min(tb.top, sm.top) - 2;
      const bottom = Math.max(tb.bottom, sm.bottom) + 4;
      return x >= left && x <= right && y >= top && y <= bottom;
    };
    const onMove = (e) => {
      if (isInsideCombinedBox(e.clientX, e.clientY)) {
        clearTimeout(scheduleMenuTimerRef.current);
      } else {
        clearTimeout(scheduleMenuTimerRef.current);
        setScheduleMenuOpen(false);
      }
    };
    const onDocLeave = () => {
      clearTimeout(scheduleMenuTimerRef.current);
      setScheduleMenuOpen(false);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onDocLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onDocLeave);
    };
  }, [scheduleMenuOpen]);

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

  // Hover-controlled clock subscription popup:
  // Opens on hover -> holds 1s after mouse leaves -> very slow fade-out -> instant fast fade-in on re-hover
  const handleSubHoverEnter = useCallback(() => {
    clearTimeout(subHoldTimerRef.current);
    clearTimeout(subFadeTimerRef.current);
    setSubDockPhase('open');
  }, []);

  const handleSubHoverLeave = useCallback(() => {
    clearTimeout(subHoldTimerRef.current);
    clearTimeout(subFadeTimerRef.current);
    subHoldTimerRef.current = setTimeout(() => {
      setSubDockPhase('fading');
      subFadeTimerRef.current = setTimeout(() => {
        setSubDockPhase('closed');
        setSubShopTab(null);
      }, 2600);
    }, 1000);
  }, []);

  useEffect(
    () => () => {
      clearTimeout(gachaRevealTimerRef.current);
      clearTimeout(miniPulseTimerRef.current);
      clearTimeout(miniDeferSafetyRef.current);
      clearTimeout(scheduleMenuTimerRef.current);
      clearTimeout(subHoldTimerRef.current);
      clearTimeout(subFadeTimerRef.current);
      clearTimeout(subNoticeTimerRef.current);
    },
    []
  );

  // Item #2: Dynamic TopNav responsive layout:
  // - Total connected user count stays pinned at far-left ALWAYS
  // - Ticker stretches up to boss card list left edge (max 530px = MIN-mode card width), hides ONLY ticker when crowded
  // - Mini-card & MIN/MAX toggle hide cleanly before overlapping right edge of nav tabs
  useEffect(() => {
    const checkNavCrowd = () => {
      const inner = topNavInnerRef.current;
      const tabsEl = navTabsRef.current;
      const modeEl = modeSegRef.current;
      const clockEl = liveClockRef.current;
      const clanEl = clanGroupRef.current;
      if (!inner || !tabsEl || !modeEl || !clockEl) return;

      const innerRect = inner.getBoundingClientRect();
      const tabsRect = tabsEl.getBoundingClientRect();
      const modeNaturalW = modeEl.offsetWidth || 88;
      const clockNaturalW = clockEl.offsetWidth || 78;
      const miniCardNaturalW = navMiniCardRef.current ? navMiniCardRef.current.offsetWidth || 26 : 0;
      const clanNaturalW = clanEl ? clanEl.scrollWidth || 190 : 0;
      const countBadgeW = 48;
      const margin = 10;

      // Boss card list left edge (MAX: 840px, MIN: 530px centered inside viewport)
      const cardW = viewMode === 'min' ? 530 : 840;
      const bossCardLeftEdge = innerRect.left + Math.max(6, (innerRect.width - cardW) / 2);

      // Right boundary for left-side ticker: stop at boss card list left edge AND never overlap nav tabs
      const tickerRightLimit = Math.min(bossCardLeftEdge - 6, tabsRect.left - margin);
      const availForTicker = Math.floor(tickerRightLimit - (innerRect.left + countBadgeW + 8));
      const hideTicker = availForTicker < 56;
      const tickerMaxW = hideTicker ? 0 : Math.min(530, availForTicker);

      // Clan/alliance fields sit right after ticker if space allows without crossing nav tabs
      const clanStart = innerRect.left + countBadgeW + (hideTicker ? 8 : tickerMaxW + 16);
      const hideClan = clanStart + clanNaturalW + margin > tabsRect.left;

      // Right side crowding: use ACTUAL live DOM bounding rects so hidden sibling width NEVER fools collision check!
      // Hide mini-card the moment it approaches/touches 환경설정 (navTabs right edge), then hide MIN/MAX next
      const miniRect = navMiniCardRef.current
        ? navMiniCardRef.current.getBoundingClientRect()
        : null;
      const modeRect = modeEl.getBoundingClientRect();
      const hideMiniCard = Boolean(
        miniRect && miniRect.width > 0 && miniRect.left < tabsRect.right + 10
      );
      const hideMode = Boolean(modeRect.width > 0 && modeRect.left < tabsRect.right + 10);

      setNavCrowd((prev) =>
        prev.hideClan === hideClan &&
        prev.hideTicker === hideTicker &&
        prev.tickerMaxW === tickerMaxW &&
        prev.hideMiniCard === hideMiniCard &&
        prev.hideMode === hideMode
          ? prev
          : { hideClan, hideTicker, tickerMaxW, hideMiniCard, hideMode }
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
  }, [settings.fontSize, settings.theme, viewMode, activeTab]);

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

      // Show individual browser/system popups per boss so cut/miss controls stay per-boss
      for (const { boss, minutesLeft } of sorted) {
        const { line1, line2 } = buildAlertLines(boss, minutesLeft, cfg.alertContent);
        const isSpawnAlert = minutesLeft === 0;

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

      // Item #1: Consolidate voice alerts for same 1-second timestamp OR 10-second 3+ boss cluster:
      // Speak ALL boss names in priority order first, then play '등장했습니다' / 'N분 남았습니다' ONCE!
      if (cfg.alertContent !== 'off') {
        const voiceGroupMap = new Map();
        for (const item of sorted) {
          const secKey = Math.floor((item.boss.nextSpawnAt || 0) / 1000);
          const gKey = item.voiceGroupKey || `${item.minutesLeft}:${secKey}`;
          if (!voiceGroupMap.has(gKey)) {
            voiceGroupMap.set(gKey, {
              minutesLeft: item.minutesLeft,
              maxGradeRank: GRADE_META[item.boss.grade]?.rank || 0,
              bossNames: [],
              forceFast: Boolean(item.forceFast || forceFast)
            });
          }
          const grp = voiceGroupMap.get(gKey);
          grp.maxGradeRank = Math.max(grp.maxGradeRank, GRADE_META[item.boss.grade]?.rank || 0);
          if (item.boss.name && !grp.bossNames.includes(item.boss.name)) {
            grp.bossNames.push(item.boss.name);
          }
          if (item.forceFast) grp.forceFast = true;
        }

        const voiceEntries = [];
        voiceGroupMap.forEach((grp) => {
          const isSpawnAlert = grp.minutesLeft === 0;
          const namesJoined = grp.bossNames.join(', ');
          const fallbackText = isSpawnAlert
            ? cfg.alertContent === 'remain'
              ? '보스가 등장했습니다.'
              : `${namesJoined}, 등장했습니다.`
            : cfg.alertContent === 'remain'
              ? `보스 등장시간까지 ${grp.minutesLeft}분 남았습니다.`
              : `${namesJoined}, 등장시간 ${grp.minutesLeft}분 남았습니다.`;

          voiceEntries.push({
            bossName: grp.bossNames[0] || '',
            bossNames: grp.bossNames,
            gradeRank: grp.maxGradeRank,
            minutesLeft: grp.minutesLeft,
            contentMode: cfg.alertContent,
            speed: cfg.voiceSpeed ?? 25,
            volume: cfg.voiceVolume,
            fallbackText,
            forceFast: grp.forceFast || grp.bossNames.length >= 3
          });
        });

        if (voiceEntries.length > 0) {
          enqueueBossVoiceBatch(voiceEntries, cfg.voice);
        }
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
      const preMs = (Number(cfg.preAlertSec) || 0) * 1000;
      const transferredRecords = [];
      const triggeredAlerts = [];
      let changed = false;

      let updatedBosses = currentBosses.map((b) => {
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
            // Hidden world bosses, muted bosses, or eye-hidden bosses NEVER fire alerts
            if ((!b.isWorldBoss || showWorldBossesRef.current) && !b.muted && !b.hidden) {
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

      // Item #1 (Rule B): Whenever 3+ eligible bosses fall within 10 seconds of a triggered alert for the same minutesLeft,
      // bundle all of them into a single consolidated fast voice announcement (boss names first, suffix once).
      if (triggeredAlerts.length > 0) {
        const hitMins = [...new Set(triggeredAlerts.map((a) => a.minutesLeft))];
        for (const m of hitMins) {
          const alreadyForM = triggeredAlerts.filter((a) => a.minutesLeft === m);
          const soonIds = new Set();
          const soonBosses = [];
          for (const b of updatedBosses) {
            if (b.alerted?.[m]) continue;
            if ((b.isWorldBoss && !showWorldBossesRef.current) || b.muted || b.hidden) continue;
            const alertDiff = b.nextSpawnAt - currentNow - preMs;
            if (alertDiff > m * MIN && alertDiff <= m * MIN + 10000) {
              soonIds.add(b.id);
              soonBosses.push(b);
            }
          }
          if (alreadyForM.length + soonBosses.length >= 3) {
            const clusterKey = `cluster10s_${m}`;
            alreadyForM.forEach((a) => {
              a.voiceGroupKey = clusterKey;
              a.forceFast = true;
            });
            soonBosses.forEach((b) => {
              triggeredAlerts.push({
                boss: b,
                minutesLeft: m,
                voiceGroupKey: clusterKey,
                forceFast: true
              });
            });
            if (soonIds.size > 0) {
              updatedBosses = updatedBosses.map((b) =>
                soonIds.has(b.id) ? { ...b, alerted: { ...b.alerted, [m]: true } } : b
              );
              changed = true;
            }
          }
        }
      }

      // Also keep all non-active purchased/hidden server DBs advancing automatically in background
      const activeSid = activeServerIdRef.current;
      const allMap = bossesByServerRef.current;
      const bgUpdates = {};
      let hasBgUpdates = false;
      Object.keys(allMap).forEach((sid) => {
        if (sid === activeSid) return;
        const list = allMap[sid];
        if (!Array.isArray(list)) return;
        let listChanged = false;
        const nextList = list.map((b) => {
          if (currentNow - b.nextSpawnAt < 5 * MIN) return b;
          let nextLastCutAt = b.lastCutAt;
          let nextSpawnAt = b.nextSpawnAt;
          let nextMissCount = b.missCount || 0;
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
              listChanged = true;
            }
          } else {
            const respawnMs = Math.max(1, Number(b.respawnMin) || 60) * MIN;
            let guard = 0;
            while (currentNow - nextSpawnAt >= 5 * MIN && guard < 100) {
              nextLastCutAt = nextSpawnAt;
              nextSpawnAt += respawnMs;
              nextMissCount += 1;
              guard += 1;
              listChanged = true;
            }
          }
          return listChanged
            ? {
                ...b,
                lastCutAt: nextLastCutAt,
                nextSpawnAt,
                missCount: nextMissCount,
                alerted: {},
                actionLocked: false,
                lastAction: null
              }
            : b;
        });
        if (listChanged) {
          bgUpdates[sid] = nextList.sort(compareBossSchedule);
          hasBgUpdates = true;
        }
      });
      if (hasBgUpdates) {
        setBossesByServer((prev) => ({ ...prev, ...bgUpdates }));
      }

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
          const sorted = [...updatedBosses].sort(compareBossSchedule);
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
      ).filter((b) => !b.muted && !b.hidden && b.nextSpawnAt > currentNow);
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
        .sort(compareBossSchedule)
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

  const handleToggleHideBoss = useCallback(
    (id) => {
      touchInteraction();
      setBosses((prev) => prev.map((b) => (b.id === id ? { ...b, hidden: !b.hidden } : b)));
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
    const curSrv = serverStateRef.current;
    const foundExtra =
      curSrv.activeId !== 'primary'
        ? (curSrv.extras || []).find((x) => x.id === curSrv.activeId)
        : null;
    const srvKey = getServerClanKey(foundExtra || curSrv.primary);
    setClanNamesByServer((prev) => {
      const existing = prev[srvKey] || { clanName: '', allianceName: '' };
      const next = {
        ...prev,
        [srvKey]: { ...existing, [key]: val.trim() }
      };
      try {
        localStorage.setItem(CLAN_BY_SERVER_STORAGE_KEY, JSON.stringify(next));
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
          [serverId]: createInitialBosses(Date.now()).sort(compareBossSchedule)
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

  const handleSetFavoriteServer = useCallback(
    (serverId) => {
      setServerState((prev) => {
        const valid =
          serverId === 'primary' || prev.extras.some((x) => x.id === serverId);
        if (!valid) return prev;
        const next = { ...prev, favoriteId: serverId, activeId: serverId };
        persistServerState(next);
        return next;
      });
    },
    [persistServerState]
  );

  // Non-destructive exposure toggle: clicking X hides server from Schedule bar while preserving its purchased status & schedule DB!
  const handleToggleExposeServer = useCallback(
    (serverId, nextExposed) => {
      setServerState((prev) => {
        const nextPrimary =
          serverId === 'primary'
            ? { ...prev.primary, exposed: nextExposed }
            : prev.primary;
        const nextExtras = prev.extras.map((x) =>
          x.id === serverId ? { ...x, exposed: nextExposed } : x
        );

        const exposedPool = [
          ...(nextPrimary.exposed !== false ? [{ id: 'primary' }] : []),
          ...nextExtras.filter((x) => x.exposed !== false)
        ];
        // Never hide the very last exposed server
        if (exposedPool.length === 0) return prev;

        let nextActive = prev.activeId;
        if (!nextExposed && prev.activeId === serverId) {
          nextActive = exposedPool[0].id;
        } else if (nextExposed) {
          nextActive = serverId;
        }

        let nextFav = prev.favoriteId || 'primary';
        if (!nextExposed && nextFav === serverId) {
          nextFav = exposedPool[0].id;
        }

        const next = {
          ...prev,
          primary: nextPrimary,
          extras: nextExtras,
          activeId: nextActive,
          favoriteId: nextFav
        };
        persistServerState(next);
        return next;
      });
    },
    [persistServerState]
  );

  const handleAddExtraServer = useCallback(
    ({ world, num, emblem }) => {
      const curSrv = serverStateRef.current;
      const isPrimaryMatch = curSrv.primary?.world === world && curSrv.primary?.num === num;
      const existingExtra = curSrv.extras.find((x) => x.world === world && x.num === num);
      const isBrandNew = !isPrimaryMatch && !existingExtra;
      const freshId = `srv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

      setServerState((prev) => {
        if (prev.primary?.world === world && prev.primary?.num === num) {
          const next = {
            ...prev,
            primary: {
              ...prev.primary,
              emblem: emblem || prev.primary.emblem || 'house',
              exposed: true
            },
            activeId: 'primary'
          };
          persistServerState(next);
          return next;
        }
        const existing = prev.extras.find((x) => x.world === world && x.num === num);
        if (existing) {
          const next = {
            ...prev,
            extras: prev.extras.map((x) =>
              x.id === existing.id ? { ...x, emblem, exposed: true } : x
            ),
            activeId: existing.id
          };
          persistServerState(next);
          return next;
        }
        const newSrv = {
          id: freshId,
          world,
          num,
          emblem: emblem || 'house',
          exposed: true,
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
      if (isBrandNew) {
        setSubState((prev) => {
          if ((prev.serverTickets || 0) <= 0) return prev;
          const next = { ...prev, serverTickets: prev.serverTickets - 1 };
          try {
            localStorage.setItem(SUB_STATE_STORAGE_KEY, JSON.stringify(next));
          } catch (_) {}
          return next;
        });
        setBossesByServer((prev) => {
          if (prev[freshId]) return prev;
          return {
            ...prev,
            [freshId]: createInitialBosses(Date.now()).sort(compareBossSchedule)
          };
        });
      }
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
          activeId: prev.activeId === serverId ? 'primary' : prev.activeId,
          favoriteId: prev.favoriteId === serverId ? 'primary' : prev.favoriteId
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
      const now = Date.now();
      const baseExp = Math.max(now, prev.expiresAt || now + prev.remainingDays * DAY_MS);
      const nextExp = baseExp + prev.availableGachaDays * DAY_MS;
      const next = {
        ...prev,
        expiresAt: nextExp,
        remainingDays: Math.max(0, Math.ceil((nextExp - now) / DAY_MS)),
        availableGachaDays: 0,
        usedGachaDays: prev.usedGachaDays + prev.availableGachaDays
      };
      persistSubState(next);
      return next;
    });
  }, [persistSubState]);

  const flashSubNotice = useCallback((msg) => {
    setSubPurchaseNotice(msg);
    clearTimeout(subNoticeTimerRef.current);
    subNoticeTimerRef.current = setTimeout(() => {
      setSubPurchaseNotice('');
    }, 2200);
  }, []);

  const handleCheckoutSubCart = useCallback(() => {
    if (!selectedSubPlan && !selectedServerPack) return;
    const addDays = selectedSubPlan?.days || 0;
    const addTickets = selectedServerPack?.count || 0;
    setSubState((prev) => {
      const now = Date.now();
      const baseExp = Math.max(now, prev.expiresAt || now + prev.remainingDays * DAY_MS);
      const nextExp = baseExp + addDays * DAY_MS;
      const next = {
        ...prev,
        expiresAt: nextExp,
        remainingDays: Math.max(0, Math.ceil((nextExp - now) / DAY_MS)),
        serverTickets: (prev.serverTickets || 0) + addTickets
      };
      persistSubState(next);
      return next;
    });
    const parts = [];
    if (addDays > 0) parts.push(`구독권 +${addDays}일`);
    if (addTickets > 0) parts.push(`추가권 +${addTickets}개`);
    flashSubNotice(
      settingsRef.current?.lang === 'en'
        ? `Purchased (${addDays ? `+${addDays}d` : ''}${addDays && addTickets ? ' · ' : ''}${addTickets ? `+${addTickets}x` : ''})`
        : `${parts.join(' · ')} 결제 완료`
    );
    setSelectedSubPlan(null);
    setSelectedServerPack(null);
  }, [selectedSubPlan, selectedServerPack, persistSubState, flashSubNotice]);

  const handleDismissTutorialForever = useCallback(() => {
    try {
      localStorage.setItem(TUTORIAL_DISMISSED_KEY, '1');
    } catch (_) {}
    setTutorialOpen(false);
    if (tutorialReturnTabRef.current) {
      setActiveTab(tutorialReturnTabRef.current.tab);
      setScheduleSubTab(tutorialReturnTabRef.current.subTab);
      tutorialReturnTabRef.current = null;
    }
  }, []);

  const handleOpenTutorial = useCallback(() => {
    tutorialReturnTabRef.current = { tab: activeTab, subTab: scheduleSubTab };
    setTutorialOpen(true);
  }, [activeTab, scheduleSubTab]);

  const handleCloseTutorial = useCallback((completed = false) => {
    setTutorialOpen(false);
    if (completed) {
      setActiveTab('schedule');
      setScheduleSubTab('bosstime');
      tutorialReturnTabRef.current = null;
    } else if (tutorialReturnTabRef.current) {
      setActiveTab(tutorialReturnTabRef.current.tab);
      setScheduleSubTab(tutorialReturnTabRef.current.subTab);
      tutorialReturnTabRef.current = null;
    }
  }, []);

  const handleTutorialStepTab = useCallback((tab, subTab = 'bosstime', step = 0) => {
    if (!tab) return;
    setActiveTab(tab);
    if (tab === 'schedule') setScheduleSubTab(subTab);
    requestAnimationFrame(() => {
      const pane = paneRef.current;
      if (!pane) return;
      if (tab === 'gacha' && step === 3) {
        const grid = pane.querySelector('.gacha-stage-grid');
        if (grid) {
          const paneTop = pane.getBoundingClientRect().top;
          const gridTop = grid.getBoundingClientRect().top;
          pane.scrollTop = Math.max(0, pane.scrollTop + (gridTop - paneTop) - 10);
          return;
        }
      }
      pane.scrollTop = 0;
    });
  }, []);

  const handlePickGachaCard = useCallback(
    (slotIdx, flipDir = 'right') => {
      const drawnAt = Date.now();
      const ownerName = currentUser?.name || '내캐릭';
      let pickedCard = null;

      setGachaRound((prev) => {
        if (prev.pickedSlot !== null) return prev;
        const nextCards = prev.cards.map((c, idx) => {
          if (idx !== slotIdx) return c;
          const resolved = resolveCardForDirection(c, flipDir);
          return { ...resolved, drawnAt, drawnBy: ownerName, flipDir };
        });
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
        // Keep the previous TopNav mini-card displayed until the curved flying card lands on it
        const prevMini = gachaHistoryRef.current?.[0] || null;
        if (prevMini && prevMini.uid !== pickedCard.uid) {
          setDeferredMiniCard(prevMini);
          clearTimeout(miniDeferSafetyRef.current);
          miniDeferSafetyRef.current = setTimeout(() => {
            setDeferredMiniCard(null);
          }, 3000);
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
    clearTimeout(miniDeferSafetyRef.current);
    setDeferredMiniCard(null);
    const fresh = createFreshGachaRound(getGachaCycleKey(Date.now()));
    try {
      localStorage.setItem(GACHA_ROUND_STORAGE_KEY, JSON.stringify(fresh));
    } catch (_) {}
    setGachaRound(fresh);
  }, []);

  const handleLaunchMiniFly = useCallback((card, fromRect) => {
    if (!card || !fromRect) return;
    clearTimeout(miniDeferSafetyRef.current);
    setGachaFlight({
      id: Date.now(),
      card,
      fromRect
    });
  }, []);

  const handleMiniFlyLanded = useCallback(() => {
    clearTimeout(miniDeferSafetyRef.current);
    setDeferredMiniCard(null);
    setGachaFlight(null);
    setMiniCardPulse(true);
    clearTimeout(miniPulseTimerRef.current);
    miniPulseTimerRef.current = setTimeout(() => {
      setMiniCardPulse(false);
    }, 520);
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

  const latestDrawnCard = deferredMiniCard || gachaHistory[0] || null;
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

  const activeServerClanKey = getServerClanKey(activeServer);
  const clanNames = useMemo(
    () => clanNamesByServer[activeServerClanKey] || { clanName: '', allianceName: '' },
    [clanNamesByServer, activeServerClanKey]
  );

  const lang = settings.lang || 'ko';
  const t = useT(lang);

  // Item #1: Live subscription remaining time; show persistent golden HH:MM:SS badge under clock when <= 3 days remain
  const subRemainMs = Math.max(
    0,
    (subState.expiresAt || nowMs + (subState.remainingDays || 0) * DAY_MS) - nowMs
  );
  const displaySubDays = Math.max(0, Math.ceil(subRemainMs / DAY_MS));
  const showSubExpiryBadge = subRemainMs > 0 && subRemainMs <= 3 * DAY_MS;

  const worldFilteredBosses = useMemo(
    () => (showWorldBosses ? bosses : bosses.filter((b) => !b.isWorldBoss)),
    [bosses, showWorldBosses]
  );

  const hiddenBossCount = useMemo(
    () => worldFilteredBosses.filter((b) => b.hidden).length,
    [worldFilteredBosses]
  );

  const baseVisibleBosses = useMemo(
    () =>
      showHiddenBosses
        ? worldFilteredBosses
        : worldFilteredBosses.filter((b) => !b.hidden),
    [worldFilteredBosses, showHiddenBosses]
  );

  // Do not hide cards on Schedule search — keep full list and highlight matches instead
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
            <div className="top-nav-left" ref={topNavLeftRef}>
              <PresenceTicker
                users={presenceUsers}
                hideTicker={navCrowd.hideTicker}
                tickerMaxWidth={navCrowd.tickerMaxW}
              />
              <div
                ref={clanGroupRef}
                className={`clan-name-group${navCrowd.hideClan ? ' is-crowded-out' : ''}`}
              >
                <DoubleClickField
                  key={`clan_${activeServerClanKey}`}
                  className="clan-name-field"
                  value={clanNames.clanName}
                  displayText={clanNames.clanName}
                  placeholder="혈맹 이름"
                  inputPlaceholder="혈맹 이름"
                  onCommit={(v) => handleUpdateClanName('clanName', v)}
                />
                <span className="clan-sep" aria-hidden="true" />
                <DoubleClickField
                  key={`alliance_${activeServerClanKey}`}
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
                className={`nav-tab-dropdown-wrap${scheduleMenuOpen ? ' is-menu-open' : ''}`}
                data-tutorial="nav-schedule"
                onMouseEnter={handleScheduleHoverEnter}
              >
                <button
                  ref={scheduleTabBtnRef}
                  type="button"
                  role="tab"
                  className={`nav-tab${activeTab === 'schedule' ? ' active' : ''}`}
                  onMouseEnter={handleScheduleHoverEnter}
                  onMouseLeave={handleScheduleTabLeave}
                  onClick={() => {
                    setActiveTab('schedule');
                    setScheduleSubTab('bosstime');
                  }}
                >
                  {t.navSchedule}
                </button>
                <div
                  ref={scheduleSubmenuRef}
                  className="nav-submenu"
                  role="menu"
                  onMouseEnter={handleScheduleHoverEnter}
                >
                  <button
                    type="button"
                    role="menuitem"
                    className={`nav-submenu-item${activeTab === 'schedule' && scheduleSubTab === 'bosstime' ? ' active' : ''}`}
                    style={{ '--sub-i': 0 }}
                    onClick={() => {
                      setActiveTab('schedule');
                      setScheduleSubTab('bosstime');
                      setScheduleMenuOpen(false);
                    }}
                  >
                    {lang === 'en' ? 'Boss Time' : '보스 타임'}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={`nav-submenu-item${activeTab === 'schedule' && scheduleSubTab === 'calendar' ? ' active' : ''}`}
                    style={{ '--sub-i': 1 }}
                    onClick={() => {
                      setActiveTab('schedule');
                      setScheduleSubTab('calendar');
                      setScheduleMenuOpen(false);
                    }}
                  >
                    {lang === 'en' ? 'Calendar' : '캘린더'}
                  </button>
                </div>
              </div>
              <button
                type="button"
                role="tab"
                data-tutorial="nav-settlement"
                className={`nav-tab${activeTab === 'settlement' ? ' active' : ''}`}
                onClick={() => setActiveTab('settlement')}
              >
                {t.navSettlement}
                <span className="nav-badge tabular">{pendingBadgeCount}</span>
              </button>
              <button
                type="button"
                role="tab"
                data-tutorial="nav-gacha"
                className={`nav-tab${activeTab === 'gacha' ? ' active' : ''}`}
                onClick={() => setActiveTab('gacha')}
              >
                {t.navGacha}
              </button>
              <button
                type="button"
                role="tab"
                data-tutorial="nav-settings"
                className={`nav-tab${activeTab === 'settings' ? ' active' : ''}`}
                onClick={() => setActiveTab('settings')}
              >
                {t.navSettings}
              </button>
            </nav>
            <div className="top-nav-right">
              {latestDrawnCard && (
                <button
                  ref={navMiniCardRef}
                  type="button"
                  data-tutorial="nav-mini-card"
                  className={`nav-mini-card-btn grade-${latestDrawnCard.grade}${miniCardPulse ? ' is-arrival-pulse' : ''}${navCrowd.hideMiniCard ? ' is-crowded-out' : ''}`}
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
              <div
                className="clock-stack-wrap"
                data-tutorial="nav-clock"
                onMouseEnter={handleSubHoverEnter}
                onMouseLeave={handleSubHoverLeave}
              >
                <div
                  className={`live-clock clickable tabular${subDockPhase !== 'closed' ? ' is-open' : ''}`}
                  ref={liveClockRef}
                >
                  {formatHMS(nowMs)}
                </div>
                {showSubExpiryBadge && (
                  <div
                    className="clock-sub-warn-badge tabular"
                    title={
                      lang === 'en'
                        ? 'Subscription expires within 3 days'
                        : '구독 만료 3일 미만 남음'
                    }
                  >
                    {formatRemain(subRemainMs)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {activeTab === 'schedule' && scheduleSubTab === 'bosstime' && (
          <ServerOpenBar
            lang={lang}
            serverOpenTime={serverOpenTime}
            onChangeServerTime={setServerOpenTime}
            onResetAll={handleResetAll}
            showWorldBosses={showWorldBosses}
            onToggleWorldBosses={() => setShowWorldBosses((v) => !v)}
            showHiddenBosses={showHiddenBosses}
            hiddenBossCount={hiddenBossCount}
            onToggleHiddenBosses={() => setShowHiddenBosses((v) => !v)}
            bossFilter={scheduleBossFilter}
            onChangeBossFilter={setScheduleBossFilter}
            filterBossPool={baseVisibleBosses}
            recentCutBosses={recentCutBosses}
            primaryServer={serverState.primary}
            extraServers={serverState.extras}
            activeServerId={serverState.activeId}
            favoriteServerId={serverState.favoriteId || 'primary'}
            onSelectServer={handleSelectActiveServer}
            onSetFavoriteServer={handleSetFavoriteServer}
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
            {activeTab === 'schedule' && scheduleSubTab === 'bosstime' && (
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
                onToggleHide={handleToggleHideBoss}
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

            {activeTab === 'schedule' && scheduleSubTab === 'calendar' && (
              <CalendarView lang={lang} />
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
                tutorialDemoActive={tutorialOpen && tutorialStepIdx === 3}
                onPickCard={handlePickGachaCard}
                onLaunchMiniFly={handleLaunchMiniFly}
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
                onResetSettings={handleResetSettings}
                onOpenTutorial={handleOpenTutorial}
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

      {/* Top-Right Clock Hover Subscription Glassmorphism Popup (3s hold -> slow fade-out -> fast fade-in on re-hover + expandable shop) */}
      <div
        ref={subDockRef}
        className={`sub-clock-dock phase-${subDockPhase}`}
        onMouseEnter={handleSubHoverEnter}
        onMouseLeave={handleSubHoverLeave}
      >
        <div className="sub-clock-panel">
          <div className="sub-clock-panel-inner">
            <div className="sub-metric-row">
              <span className="sub-metric-label">
                {lang === 'en' ? 'Remaining Sub' : '남은 구독일'}
              </span>
              <span className="sub-metric-val tabular">
                {displaySubDays}
                {t.gachaDaysUnit}
              </span>
            </div>
            <div className="sub-metric-row">
              <span className="sub-metric-label">
                {lang === 'en' ? 'Gacha Sub Left' : '남은 가챠 구독일'}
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
                    {lang === 'en' ? 'Use' : '사용'}
                  </button>
                )}
              </span>
            </div>
            <div className="sub-metric-row">
              <span className="sub-metric-label">
                {lang === 'en' ? 'Total Gacha Sub' : '누적 가챠 구독일'}
              </span>
              <span className="sub-metric-val muted tabular">
                {subState.usedGachaDays}
                {t.gachaDaysUnit}
              </span>
            </div>

            <div className="sub-shop-btn-row">
              <button
                type="button"
                className={`sub-shop-tab-btn${subShopTab === 'sub' ? ' active' : ''}${selectedSubPlan ? ' has-picked' : ''}`}
                onClick={() => setSubShopTab((cur) => (cur === 'sub' ? null : 'sub'))}
              >
                <span>{lang === 'en' ? 'Subscription' : '구독권'}</span>
                {selectedSubPlan && <span className="sub-picked-dot" aria-hidden="true" />}
              </button>
              <button
                type="button"
                className={`sub-shop-tab-btn${subShopTab === 'server' ? ' active' : ''}${selectedServerPack ? ' has-picked' : ''}`}
                onClick={() => setSubShopTab((cur) => (cur === 'server' ? null : 'server'))}
              >
                <span>{lang === 'en' ? 'Server Add-on' : '서버 추가권'}</span>
                {(subState.serverTickets || 0) > 0 && (
                  <span className="sub-ticket-badge tabular">{subState.serverTickets}</span>
                )}
              </button>
            </div>

            <div className={`sub-shop-drawer${subShopTab ? ' open' : ''}`}>
              <div className="sub-shop-drawer-inner">
                {subShopTab === 'sub' && (
                  <div className="sub-shop-list">
                    {SUB_PLANS.map((plan) => {
                      const isSel = selectedSubPlan?.id === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          className={`sub-shop-item${isSel ? ' selected' : ''}`}
                          onClick={() =>
                            setSelectedSubPlan((cur) => (cur?.id === plan.id ? null : plan))
                          }
                        >
                          <span className="sub-shop-item-name tabular">
                            {lang === 'en' ? plan.labelEn : plan.labelKo}
                          </span>
                          <span className="sub-shop-item-price-col tabular">
                            {plan.origPrice && (
                              <span className="sub-shop-orig">
                                {plan.origPrice.toLocaleString('ko-KR')}
                              </span>
                            )}
                            <span className="sub-shop-price">
                              {plan.price.toLocaleString('ko-KR')}원
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {subShopTab === 'server' && (
                  <div className="sub-shop-list">
                    <div className="sub-shop-hint">
                      {lang === 'en'
                        ? 'Active until subscription expires'
                        : '추가한 서버는 구독 만료일까지 유지'}
                    </div>
                    {SERVER_TICKET_PACKS.map((pack) => {
                      const isSel = selectedServerPack?.id === pack.id;
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          className={`sub-shop-item${isSel ? ' selected' : ''}`}
                          onClick={() =>
                            setSelectedServerPack((cur) => (cur?.id === pack.id ? null : pack))
                          }
                        >
                          <span className="sub-shop-item-name tabular">
                            {lang === 'en' ? pack.labelEn : pack.labelKo}
                          </span>
                          <span className="sub-shop-item-price-col tabular">
                            {pack.origPrice && (
                              <span className="sub-shop-orig">
                                {pack.origPrice.toLocaleString('ko-KR')}
                              </span>
                            )}
                            <span className="sub-shop-price">
                              {pack.price.toLocaleString('ko-KR')}원
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {(selectedSubPlan || selectedServerPack) && (
              <div className="sub-cart-box">
                <div className="sub-cart-items">
                  {selectedSubPlan && (
                    <div className="sub-cart-row">
                      <span className="sub-cart-name">
                        {lang === 'en'
                          ? `Sub ${selectedSubPlan.labelEn}`
                          : `구독권 ${selectedSubPlan.labelKo}`}
                      </span>
                      <span className="sub-cart-right tabular">
                        <span>{selectedSubPlan.price.toLocaleString('ko-KR')}원</span>
                        <button
                          type="button"
                          className="sub-cart-remove"
                          aria-label="선택 취소"
                          onClick={() => setSelectedSubPlan(null)}
                        >
                          ×
                        </button>
                      </span>
                    </div>
                  )}
                  {selectedServerPack && (
                    <div className="sub-cart-row">
                      <span className="sub-cart-name">
                        {lang === 'en'
                          ? `Ticket ${selectedServerPack.labelEn}`
                          : `서버 추가권 ${selectedServerPack.labelKo}`}
                      </span>
                      <span className="sub-cart-right tabular">
                        <span>{selectedServerPack.price.toLocaleString('ko-KR')}원</span>
                        <button
                          type="button"
                          className="sub-cart-remove"
                          aria-label="선택 취소"
                          onClick={() => setSelectedServerPack(null)}
                        >
                          ×
                        </button>
                      </span>
                    </div>
                  )}
                </div>
                <div className="sub-cart-footer">
                  <span className="sub-cart-total tabular">
                    {(
                      (selectedSubPlan?.price || 0) + (selectedServerPack?.price || 0)
                    ).toLocaleString('ko-KR')}
                    원
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary sub-cart-buy-btn"
                    onClick={handleCheckoutSubCart}
                  >
                    {lang === 'en' ? 'Buy' : '구매'}
                  </button>
                </div>
              </div>
            )}

            {subPurchaseNotice && (
              <div className="sub-shop-notice">{subPurchaseNotice}</div>
            )}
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
        favoriteServerId={serverState.favoriteId || 'primary'}
        serverTickets={subState.serverTickets || 0}
        onSelectPrimary={handleSelectPrimaryServer}
        onUpdatePrimaryEmblem={handleUpdatePrimaryEmblem}
        onSelectExtra={handleSelectActiveServer}
        onAddExtraServer={handleAddExtraServer}
        onUpdateExtraEmblem={handleUpdateExtraEmblem}
        onSetFavoriteServer={handleSetFavoriteServer}
        onToggleExposeServer={handleToggleExposeServer}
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

      <GachaFlyToNavPortal
        flight={gachaFlight}
        targetRef={navMiniCardRef}
        onLanded={handleMiniFlyLanded}
      />

      <GachaShowcaseModal
        open={showcaseState.open}
        initialCard={showcaseState.card}
        originRect={showcaseState.originRect}
        allCards={gachaHistory}
        lang={lang}
        selectedServer={activeServer}
        onClose={() => setShowcaseState((prev) => ({ ...prev, open: false }))}
      />

      <TutorialModal
        open={tutorialOpen}
        lang={lang}
        onStepChange={setTutorialStepIdx}
        onStepTabChange={handleTutorialStepTab}
        onClose={handleCloseTutorial}
        onDontShowAgain={handleDismissTutorialForever}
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
