export const MIN = 60 * 1000;
export const SEC = 1000;

export const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0');

export function formatHMS(ms) {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatDateISO(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatRemain(diffMs) {
  const neg = diffMs < 0;
  const totalSec = Math.floor(Math.abs(diffMs) / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${neg ? '-' : ''}${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function normalizeHHMM(raw, fallback = '00:00') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return fallback;
  let hh = 0;
  let mm = 0;
  if (digits.length <= 2) {
    hh = parseInt(digits, 10);
  } else if (digits.length === 3) {
    hh = parseInt(digits.slice(0, 1), 10);
    mm = parseInt(digits.slice(1, 3), 10);
  } else {
    hh = parseInt(digits.slice(0, 2), 10);
    mm = parseInt(digits.slice(2, 4), 10);
  }
  hh = Math.min(23, Math.max(0, Number.isNaN(hh) ? 0 : hh));
  mm = Math.min(59, Math.max(0, Number.isNaN(mm) ? 0 : mm));
  return `${pad(hh)}:${pad(mm)}`;
}

export function normalizeDurationHHMM(raw, fallbackMin = 240) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return fallbackMin;
  let hh = 0;
  let mm = 0;
  if (digits.length <= 2) {
    hh = parseInt(digits, 10);
  } else if (digits.length === 3) {
    hh = parseInt(digits.slice(0, 1), 10);
    mm = parseInt(digits.slice(1, 3), 10);
  } else {
    hh = parseInt(digits.slice(0, 2), 10);
    mm = parseInt(digits.slice(2, 4), 10);
  }
  mm = Math.min(59, Math.max(0, Number.isNaN(mm) ? 0 : mm));
  hh = Math.max(0, Number.isNaN(hh) ? 0 : hh);
  return hh * 60 + mm;
}

export function minutesToHHMM(totalMin) {
  return `${pad(Math.floor(totalMin / 60))}:${pad(totalMin % 60)}`;
}

export function parseDirectTimeToMs(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 3) return null;
  let hh = 0;
  let mm = 0;
  let ss = 0;
  if (digits.length === 3) {
    hh = parseInt(digits.slice(0, 1), 10);
    mm = parseInt(digits.slice(1, 3), 10);
  } else if (digits.length === 4) {
    hh = parseInt(digits.slice(0, 2), 10);
    mm = parseInt(digits.slice(2, 4), 10);
  } else {
    hh = parseInt(digits.slice(0, 2), 10);
    mm = parseInt(digits.slice(2, 4), 10);
    ss = parseInt(digits.slice(4, 6), 10);
  }
  if (hh > 23 || mm > 59 || ss > 59) return null;
  const d = new Date();
  d.setHours(hh, mm, ss, 0);
  return d.getTime();
}

export function formatNumber(val) {
  const n = Number(String(val || '').replace(/[^\d]/g, ''));
  return n ? n.toLocaleString('ko-KR') : '';
}

export function formatDotDateTime(ms) {
  const d = new Date(ms);
  const dateStr = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  const timeStr = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return `${dateStr}  ${timeStr}`;
}

// Daily reset boundary at AM 05:00 local time
export function getGachaCycleKey(nowMs = Date.now()) {
  const shifted = new Date(nowMs - 5 * 3600 * 1000);
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

// Milliseconds remaining until the next daily AM 05:00 reset
export function getMsUntilNextGachaReset(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 5, 0, 0, 0);
  if (next.getTime() <= nowMs) {
    next.setDate(next.getDate() + 1);
  }
  return Math.max(0, next.getTime() - nowMs);
}

export function parseFixedTimesList(raw) {
  const tokens = String(raw || '')
    .split(/[,\s/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [];
  for (const tok of tokens) {
    const norm = normalizeHHMM(tok, '');
    if (norm && !out.includes(norm)) out.push(norm);
  }
  return out.sort();
}

// Computes the nearest future spawn timestamp from fixed HH:MM schedule (and optional weekday list 0..6)
export function computeNextFixedSpawnAt(rawTimes, fixedDays = [], nowMs = Date.now()) {
  const times = parseFixedTimesList(rawTimes);
  if (times.length === 0) return null;
  const allowedDays =
    Array.isArray(fixedDays) && fixedDays.length > 0 ? new Set(fixedDays.map(Number)) : null;

  const base = new Date(nowMs);
  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset, 0, 0, 0, 0);
    if (allowedDays && !allowedDays.has(d.getDay())) continue;
    for (const hhmm of times) {
      const [h, m] = hhmm.split(':').map(Number);
      const cand = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0).getTime();
      if (cand > nowMs) return cand;
    }
  }
  return null;
}
