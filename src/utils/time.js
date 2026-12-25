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
