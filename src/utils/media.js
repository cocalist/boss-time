import ttsManifest from '../data/ttsManifest.json';
import { formatHMS, pad } from './time';

let cachedIconDataURL = null;

export function getWindowsBinaryIconDataURL() {
  if (cachedIconDataURL) return cachedIconDataURL;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1C2232';
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(0, 0, 64, 64, 12);
    ctx.fill();
  } else {
    ctx.fillRect(0, 0, 64, 64);
  }
  ctx.strokeStyle = '#818CF8';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 56, 56);
  ctx.strokeStyle = '#C7D2FE';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(32, 22);
  ctx.lineTo(32, 33);
  ctx.lineTo(40, 37);
  ctx.stroke();
  cachedIconDataURL = c.toDataURL('image/png');
  return cachedIconDataURL;
}

// =========================================================
// SINGLETON WEB AUDIO CONTEXT + AUTO UNLOCK + FOCUS DUCKING
// =========================================================
let sharedAudioCtx = null;
let unlockBound = false;
let duckableBusGain = null;
let focusDuckingEnabled = false;
let voiceDuckActive = false;
const duckedDomMedia = new WeakMap();

export function setFocusDucking(enabled) {
  focusDuckingEnabled = Boolean(enabled);
  if (voiceDuckActive) {
    applyVoiceDuck(true);
  } else if (!focusDuckingEnabled) {
    applyVoiceDuck(false);
  }
}

function getDuckableBus(ctx) {
  if (!ctx) return null;
  if (!duckableBusGain) {
    duckableBusGain = ctx.createGain();
    duckableBusGain.gain.setValueAtTime(
      voiceDuckActive && focusDuckingEnabled ? 0.12 : 1.0,
      ctx.currentTime
    );
    duckableBusGain.connect(ctx.destination);
  }
  return duckableBusGain;
}

function applyDomMediaDuck(duck) {
  if (typeof document === 'undefined') return;
  try {
    const els = document.querySelectorAll('audio, video');
    els.forEach((el) => {
      if (el === playbackToken.activeAudio) return;
      if (duck) {
        if (!duckedDomMedia.has(el)) {
          duckedDomMedia.set(el, el.volume);
        }
        const orig = duckedDomMedia.get(el);
        el.volume = Math.max(0, Math.min(1, orig * 0.12));
      } else if (duckedDomMedia.has(el)) {
        el.volume = duckedDomMedia.get(el);
        duckedDomMedia.delete(el);
      }
    });
  } catch (_) {}
}

function applyVoiceDuck(active) {
  voiceDuckActive = Boolean(active);
  const shouldDuck = voiceDuckActive && focusDuckingEnabled;
  if (sharedAudioCtx && duckableBusGain) {
    try {
      const now = sharedAudioCtx.currentTime;
      duckableBusGain.gain.cancelScheduledValues(now);
      const target = shouldDuck ? 0.12 : 1.0;
      duckableBusGain.gain.setTargetAtTime(target, now, shouldDuck ? 0.015 : 0.14);
    } catch (_) {}
  }
  applyDomMediaDuck(shouldDuck);
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
  }
  if (!unlockBound) {
    unlockBound = true;
    const unlock = () => {
      if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }
  return sharedAudioCtx;
}

async function ensureAudioReady() {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch (_) {}
  }
  return ctx;
}

export function playAlertTone(volumePercent = 75) {
  const vol = Math.max(0, Math.min(100, Number(volumePercent) || 0)) / 100;
  if (vol <= 0) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.16 * vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34);
    osc.connect(gain);
    const bus = getDuckableBus(ctx);
    if (bus && focusDuckingEnabled && (voiceDuckActive || isVoiceBusy())) {
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueAtTime(0.12, ctx.currentTime);
    }
    gain.connect(bus || ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch (_) {}
}

// =========================================================
// IN-MEMORY AUDIOBUFFER CACHE (fetch + AudioContext + silence trim)
// =========================================================
const bufferCache = new Map(); // url -> { buffer, offset, duration }
const decodeInflight = new Map(); // url -> Promise

function canUseWebAudioFetch() {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'file:') return false;
  return Boolean(window.AudioContext || window.webkitAudioContext);
}

function computeTrimmedClip(audioBuffer) {
  const sampleRate = audioBuffer.sampleRate || 24000;
  const totalDur = audioBuffer.duration || 0;
  if (totalDur <= 0.08) {
    return { buffer: audioBuffer, offset: 0, duration: totalDur, gainScale: 1 };
  }

  const data = audioBuffer.getChannelData(0);
  const len = data.length;
  const threshold = 0.008; // ~-42 dBFS to strip Edge TTS silent MP3 padding

  let first = 0;
  while (first < len && Math.abs(data[first]) < threshold) first += 1;

  let last = len - 1;
  while (last > first && Math.abs(data[last]) < threshold) last -= 1;

  if (first >= last) {
    return { buffer: audioBuffer, offset: 0, duration: totalDur, gainScale: 1 };
  }

  // Compute RMS & peak inside voiced span for consistent perceived loudness across all clips
  let sumSq = 0;
  let peak = 0;
  const span = Math.max(1, last - first + 1);
  for (let i = first; i <= last; i += 1) {
    const v = Math.abs(data[i]);
    sumSq += v * v;
    if (v > peak) peak = v;
  }
  const rms = Math.sqrt(sumSq / span);
  const targetRms = 0.16;
  let gainScale = rms > 0.005 ? targetRms / rms : 1;
  // Prevent clipping and clamp compensation cleanly
  if (peak > 0 && gainScale * peak > 0.95) {
    gainScale = 0.95 / peak;
  }
  gainScale = Math.max(0.65, Math.min(1.4, gainScale));

  const startSec = Math.max(0, first / sampleRate - 0.015);
  const endSec = Math.min(totalDur, last / sampleRate + 0.035);
  const durSec = Math.max(0.04, endSec - startSec);
  return { buffer: audioBuffer, offset: startSec, duration: durSec, gainScale };
}

async function loadAudioBuffer(url) {
  const cached = bufferCache.get(url);
  if (cached) return cached;

  if (decodeInflight.has(url)) {
    return decodeInflight.get(url);
  }

  const task = (async () => {
    const ctx = getAudioContext();
    if (!ctx) throw new Error('no_audio_context');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`http_${res.status}`);
    const arrayBuf = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const entry = computeTrimmedClip(decoded);
    bufferCache.set(url, entry);
    return entry;
  })().finally(() => {
    decodeInflight.delete(url);
  });

  decodeInflight.set(url, task);
  return task;
}

// =========================================================
// MP3 MANIFEST RESOLVER & CLIP BUILDER
// =========================================================
function normalizeTtsKey(str) {
  return String(str || '')
    .replace(/[_\s]+/g, '')
    .trim()
    .toLowerCase();
}

function normalizeSpeed(speed) {
  const n = Number(speed);
  if (n === 0 || n === 25 || n === 50) return n;
  return 25;
}

function resolveTtsClipUrl(kind, speed, label) {
  const sp = normalizeSpeed(speed);
  const key = normalizeTtsKey(label);
  const filename = ttsManifest?.[kind]?.[sp]?.[key];
  if (!filename) return null;

  const folder = ttsManifest.folders?.[kind]?.[sp];
  if (typeof window !== 'undefined') {
    if (window.location.protocol === 'file:') {
      if (!folder) return null;
      const inDist = /\/dist\/[^/]*$/i.test(window.location.pathname.replace(/\\/g, '/'));
      const prefix = inDist ? '..' : '.';
      return `${prefix}/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`;
    }
    if (window.location.hostname.endsWith('github.io')) {
      if (!folder) return null;
      return `./${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`;
    }
  }

  // Use prefix-independent key lookup on local/LAN server so renumbered MP3s never 404
  return `/api/tts/by-key/${kind}/${sp}/${encodeURIComponent(key)}`;
}

function buildVoiceClipUrls(entry) {
  if (entry.contentMode === 'off') return null;
  const sp = entry.forceFast ? 50 : normalizeSpeed(entry.speed);
  const mins = Math.max(0, Math.round(Number(entry.minutesLeft) || 0));
  const urls = [];

  if (entry.contentMode === 'remain') {
    if (mins === 0) {
      const u = resolveTtsClipUrl('appear', sp, '보스가_등장했습니다');
      if (!u) return null;
      urls.push(u);
      return urls;
    }
    if (mins <= 60) {
      const u = resolveTtsClipUrl('appear', sp, `보스_등장시간까지_${mins}분_남았습니다`);
      if (!u) return null;
      urls.push(u);
      return urls;
    }
    const h = Math.min(12, Math.floor(mins / 60));
    const m = mins % 60;
    const uh = resolveTtsClipUrl('appear', sp, `${h}시간`);
    if (uh) urls.push(uh);
    if (m > 0) {
      const um = resolveTtsClipUrl('appear', sp, `보스_등장시간까지_${m}분_남았습니다`);
      if (!um) return null;
      urls.push(um);
    } else if (!uh) {
      return null;
    }
    return urls;
  }

  // contentMode === 'full' (보스 이름(들) 먼저 재생 + 등장/남은시간 문구 1회 재생)
  const nameList =
    Array.isArray(entry.bossNames) && entry.bossNames.length > 0
      ? entry.bossNames
      : entry.bossName
        ? [entry.bossName]
        : [];
  for (let i = 0; i < nameList.length; i += 1) {
    const bossUrl = resolveTtsClipUrl('name', sp, nameList[i]);
    if (bossUrl) urls.push(bossUrl);
  }
  if (urls.length === 0) return null;

  if (mins === 0) {
    const u = resolveTtsClipUrl('appear', sp, '등장했습니다');
    if (!u) return null;
    urls.push(u);
    return urls;
  }
  if (mins <= 60) {
    const u = resolveTtsClipUrl('appear', sp, `등장시간_${mins}분_남았습니다`);
    if (!u) return null;
    urls.push(u);
    return urls;
  }
  const h = Math.min(12, Math.floor(mins / 60));
  const m = mins % 60;
  const uh = resolveTtsClipUrl('appear', sp, `${h}시간`);
  if (uh) urls.push(uh);
  if (m > 0) {
    const um = resolveTtsClipUrl('appear', sp, `등장시간_${m}분_남았습니다`);
    if (!um) return null;
    urls.push(um);
  }
  return urls;
}

// Background RAM preloader: decodes core phrases & boss names into AudioBuffer memory
let preloadSerial = 0;

export function preloadVoicePack(bossNames = [], speed = 25) {
  if (!canUseWebAudioFetch()) return;
  const mySerial = ++preloadSerial;
  const speeds = [...new Set([normalizeSpeed(speed), 50])]; // selected speed + forced fast(50)

  const coreAppearLabels = [
    '등장했습니다',
    '보스가_등장했습니다',
    '등장시간_1분_남았습니다',
    '등장시간_2분_남았습니다',
    '등장시간_3분_남았습니다',
    '등장시간_5분_남았습니다',
    '보스_등장시간까지_1분_남았습니다',
    '보스_등장시간까지_2분_남았습니다',
    '보스_등장시간까지_3분_남았습니다',
    '보스_등장시간까지_5분_남았습니다',
    '1시간',
    '2시간'
  ];

  const queueUrls = [];
  for (const sp of speeds) {
    for (const label of coreAppearLabels) {
      const u = resolveTtsClipUrl('appear', sp, label);
      if (u && !bufferCache.has(u)) queueUrls.push(u);
    }
    for (const bn of bossNames) {
      const u = resolveTtsClipUrl('name', sp, bn);
      if (u && !bufferCache.has(u)) queueUrls.push(u);
    }
  }

  if (queueUrls.length === 0) return;

  const uniqueUrls = [...new Set(queueUrls)];
  const CONCURRENCY = 6;
  let cursor = 0;

  const worker = async () => {
    while (cursor < uniqueUrls.length && preloadSerial === mySerial) {
      const u = uniqueUrls[cursor++];
      try {
        await loadAudioBuffer(u);
      } catch (_) {}
    }
  };

  Promise.all(Array.from({ length: Math.min(CONCURRENCY, uniqueUrls.length) }, worker)).catch(
    () => {}
  );
}

// =========================================================
// SEQUENTIAL PRIORITY VOICE QUEUE (Sample-Accurate Web Audio API)
// =========================================================
const voiceQueue = [];
let voicePlaying = false;
const voiceIdleListeners = new Set();
const playbackToken = {
  current: 0,
  activeSources: [],
  activeAudio: null,
  activeTimer: null
};

export function isVoiceBusy() {
  return voicePlaying || voiceQueue.length > 0;
}

export function onVoiceIdle(listener) {
  if (typeof listener !== 'function') return () => {};
  voiceIdleListeners.add(listener);
  return () => voiceIdleListeners.delete(listener);
}

function notifyVoiceIdleIfDone() {
  if (voicePlaying || voiceQueue.length > 0) return;
  applyVoiceDuck(false);
  voiceIdleListeners.forEach((fn) => {
    try {
      fn();
    } catch (_) {}
  });
}

function sortVoiceQueue() {
  voiceQueue.sort((a, b) => {
    if (b.gradeRank !== a.gradeRank) return b.gradeRank - a.gradeRank;
    const nameCmp = (a.bossName || '').localeCompare(b.bossName || '', 'ko');
    if (nameCmp !== 0) return nameCmp;
    return (a.minutesLeft || 0) - (b.minutesLeft || 0);
  });
}

export function stopVoicePlayback() {
  playbackToken.current += 1;
  voiceQueue.length = 0;
  voicePlaying = false;

  if (playbackToken.activeTimer) {
    clearTimeout(playbackToken.activeTimer);
    playbackToken.activeTimer = null;
  }

  for (const src of playbackToken.activeSources) {
    try {
      src.onended = null;
      src.stop();
      src.disconnect();
    } catch (_) {}
  }
  playbackToken.activeSources = [];

  if (playbackToken.activeAudio) {
    try {
      playbackToken.activeAudio.pause();
      playbackToken.activeAudio.src = '';
    } catch (_) {}
    playbackToken.activeAudio = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (_) {}
  }
  notifyVoiceIdleIfDone();
}

async function playClipsViaWebAudio(urls, volume, myToken) {
  const ctx = await ensureAudioReady();
  if (!ctx || playbackToken.current !== myToken) return;

  // Fetch & decode all clips in parallel into RAM (instant if already preloaded)
  const decodedClips = await Promise.all(urls.map((u) => loadAudioBuffer(u)));
  if (playbackToken.current !== myToken) return;

  return new Promise((resolve) => {
    getDuckableBus(ctx);
    applyVoiceDuck(true);

    const masterGain = ctx.createGain();
    const effectiveVoiceGain = focusDuckingEnabled ? Math.min(1.35, volume * 1.22) : volume;
    masterGain.gain.setValueAtTime(effectiveVoiceGain, ctx.currentTime);

    let highPass = null;
    let presenceFilter = null;
    let compressor = null;
    if (focusDuckingEnabled) {
      highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.setValueAtTime(110, ctx.currentTime);

      presenceFilter = ctx.createBiquadFilter();
      presenceFilter.type = 'peaking';
      presenceFilter.frequency.setValueAtTime(2800, ctx.currentTime);
      presenceFilter.Q.setValueAtTime(1.0, ctx.currentTime);
      presenceFilter.gain.setValueAtTime(5.5, ctx.currentTime);

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-18, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(4.0, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      masterGain.connect(highPass);
      highPass.connect(presenceFilter);
      presenceFilter.connect(compressor);
      compressor.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }

    let cursor = ctx.currentTime + 0.015;
    const sources = [];
    const clipGains = [];

    for (let i = 0; i < decodedClips.length; i += 1) {
      const clip = decodedClips[i];
      const clipGain = ctx.createGain();
      clipGain.gain.setValueAtTime(clip.gainScale || 1, cursor);
      clipGain.connect(masterGain);
      clipGains.push(clipGain);

      const src = ctx.createBufferSource();
      src.buffer = clip.buffer;
      src.connect(clipGain);
      src.start(cursor, clip.offset, clip.duration);
      sources.push(src);
      cursor += clip.duration + 0.02; // 20ms crisp natural seam between words
    }

    playbackToken.activeSources = sources;
    let finished = false;

    const done = () => {
      if (finished) return;
      finished = true;
      if (playbackToken.activeTimer) {
        clearTimeout(playbackToken.activeTimer);
        playbackToken.activeTimer = null;
      }
      playbackToken.activeSources = [];
      for (const cg of clipGains) {
        try {
          cg.disconnect();
        } catch (_) {}
      }
      try {
        masterGain.disconnect();
        highPass?.disconnect();
        presenceFilter?.disconnect();
        compressor?.disconnect();
      } catch (_) {}
      resolve();
    };

    const lastSrc = sources[sources.length - 1];
    if (lastSrc) {
      lastSrc.onended = done;
    }

    const totalMs = Math.max(80, Math.ceil((cursor - ctx.currentTime) * 1000) + 160);
    playbackToken.activeTimer = setTimeout(done, totalMs);
  });
}

function playSingleHtmlAudio(url, volume, myToken) {
  return new Promise((resolve, reject) => {
    if (playbackToken.current !== myToken) {
      resolve('cancelled');
      return;
    }
    const audio = new Audio(url);
    audio.volume = Math.max(
      0,
      Math.min(1, focusDuckingEnabled ? volume * 1.25 : volume)
    );
    audio.preload = 'auto';
    playbackToken.activeAudio = audio;
    applyVoiceDuck(true);

    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
      if (playbackToken.activeAudio === audio) playbackToken.activeAudio = null;
    };

    audio.onended = () => {
      cleanup();
      resolve('ended');
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error('audio_load_error'));
    };

    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch((err) => {
        cleanup();
        reject(err);
      });
    }
  });
}

function speakFallbackPromise(text, volume, speed, myToken) {
  return new Promise((resolve) => {
    if (playbackToken.current !== myToken || !('speechSynthesis' in window) || volume <= 0) {
      resolve();
      return;
    }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      u.rate = speed === 50 ? 1.42 : speed === 0 ? 0.92 : 1.15;
      u.volume = volume;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    } catch (_) {
      resolve();
    }
  });
}

async function processVoiceQueue() {
  if (voicePlaying) return;
  voicePlaying = true;
  const myToken = playbackToken.current;
  applyVoiceDuck(true);

  try {
    while (voiceQueue.length > 0 && playbackToken.current === myToken) {
      const entry = voiceQueue.shift();
      const vol = Math.max(0, Math.min(100, Number(entry.volume) || 0)) / 100;
      if (vol <= 0) continue;

      const urls = buildVoiceClipUrls(entry);
      const effectiveSpeed = entry.forceFast ? 50 : normalizeSpeed(entry.speed);

      if (urls && urls.length > 0) {
        let failedAtIndex = -1;
        if (canUseWebAudioFetch()) {
          try {
            await playClipsViaWebAudio(urls, vol, myToken);
          } catch (_) {
            failedAtIndex = 0;
          }
        } else {
          // file:// standalone fallback via HTMLAudioElement
          for (let i = 0; i < urls.length; i += 1) {
            if (playbackToken.current !== myToken) break;
            try {
              await playSingleHtmlAudio(urls[i], vol, myToken);
            } catch (_) {
              failedAtIndex = i;
              break;
            }
          }
        }

        // Only speak full fallback if clip 0 failed (never repeat boss name twice!)
        if (failedAtIndex === 0 && playbackToken.current === myToken && entry.fallbackText) {
          await speakFallbackPromise(entry.fallbackText, vol, effectiveSpeed, myToken);
        }
      } else if (entry.fallbackText) {
        await speakFallbackPromise(entry.fallbackText, vol, effectiveSpeed, myToken);
      }

      if (voiceQueue.length > 0 && playbackToken.current === myToken) {
        await new Promise((r) => setTimeout(r, 120));
      }
    }
  } finally {
    if (playbackToken.current === myToken) {
      voicePlaying = false;
      if (voiceQueue.length > 0) {
        processVoiceQueue();
      } else {
        notifyVoiceIdleIfDone();
      }
    }
  }
}

export function enqueueBossVoiceBatch(entries, enabled) {
  if (!enabled || !Array.isArray(entries) || entries.length === 0) return;

  const validEntries = entries.filter((e) => e.contentMode !== 'off');
  if (validEntries.length === 0) return;

  // Force fast (50) playback whenever 3 or more boss alerts fire simultaneously (including bundled bossNames)
  const batchBossCount = validEntries.reduce(
    (acc, e) => acc + (Array.isArray(e.bossNames) && e.bossNames.length > 0 ? e.bossNames.length : 1),
    0
  );
  const totalPending = (voicePlaying ? 1 : 0) + voiceQueue.length + batchBossCount;
  const isForceFast = batchBossCount >= 3 || totalPending >= 3;
  if (isForceFast) {
    voiceQueue.forEach((q) => {
      q.forceFast = true;
    });
  }

  for (const e of validEntries) {
    const names =
      Array.isArray(e.bossNames) && e.bossNames.length > 0
        ? e.bossNames
        : e.bossName
          ? [e.bossName]
          : [];
    voiceQueue.push({
      bossName: names[0] || e.bossName || '',
      bossNames: names,
      gradeRank: Number(e.gradeRank) || 0,
      minutesLeft: Number(e.minutesLeft) || 0,
      contentMode: e.contentMode || 'full',
      speed: normalizeSpeed(e.speed),
      volume: e.volume ?? 75,
      fallbackText: e.fallbackText || '',
      forceFast: Boolean(e.forceFast || isForceFast)
    });
  }

  sortVoiceQueue();
  applyVoiceDuck(true);
  processVoiceQueue();
}

export function previewVoiceClip({
  bossName,
  minutesLeft = 0,
  contentMode = 'full',
  speed = 25,
  volume = 75,
  fallbackText = ''
}) {
  stopVoicePlayback();
  enqueueBossVoiceBatch(
    [
      {
        bossName,
        gradeRank: 5,
        minutesLeft,
        contentMode,
        speed,
        volume,
        fallbackText,
        forceFast: false
      }
    ],
    true
  );
}

export function speakAlert(text, enabled, volumePercent = 75) {
  const vol = Math.max(0, Math.min(100, Number(volumePercent) || 0)) / 100;
  if (!enabled || vol <= 0 || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    u.rate = 1.05;
    u.volume = vol;
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

export function buildAlertLines(boss, minutesLeft, contentMode = 'full') {
  if (contentMode === 'off') {
    return { line1: '', line2: '' };
  }
  const isNow = minutesLeft === 0;
  const mStr = isNow ? '지금 등장' : `${pad(minutesLeft)}:00 남음`;
  if (contentMode === 'remain') {
    return {
      line1: isNow ? '보스 등장 시간입니다' : `다음 보스 등장까지 ${mStr}`,
      line2: `${formatHMS(boss.nextSpawnAt)} 등장 예정`
    };
  }
  return {
    line1: `${boss.name} ${boss.prob}% · ${mStr}`,
    line2: `${boss.region || '지역 미지정'} · ${formatHMS(boss.nextSpawnAt)} 등장 예정`
  };
}

export function formatKoreanDuration(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0 && m > 0) return `${h}시간 ${m}분 후`;
  if (h > 0) return `${h}시간 후`;
  return `${m}분 후`;
}

export function formatThresholdLabel(thresholdMin) {
  if (thresholdMin === 60) return '1시간';
  if (thresholdMin === 120) return '2시간';
  return `${thresholdMin}분`;
}

export function buildDelayAlertLines(boss, thresholdMin, nowMs, contentMode = 'full') {
  if (contentMode === 'off') {
    return { line1: '', line2: '', spoken: '' };
  }
  const thresholdLabel = formatThresholdLabel(thresholdMin);
  const remainKor = formatKoreanDuration(boss.nextSpawnAt - nowMs);
  if (contentMode === 'remain') {
    return {
      line1: `${thresholdLabel} 미만 등장 보스 없음 · ${remainKor}`,
      line2: `${formatHMS(boss.nextSpawnAt)} 다음 보스 등장 예정`,
      spoken: `${thresholdLabel} 미만 등장 보스가 없습니다. 다음 보스는 ${remainKor} 등장 예정입니다.`
    };
  }
  return {
    line1: `${thresholdLabel} 미만 보스 없음 · 다음 ${boss.name} ${boss.prob}%`,
    line2: `${boss.region || '지역 미지정'} · ${formatHMS(boss.nextSpawnAt)} (${remainKor})`,
    spoken: `${thresholdLabel} 미만 등장 보스가 없습니다. 다음 보스는 ${boss.name}, ${remainKor} 등장 예정입니다.`
  };
}
