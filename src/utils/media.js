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

export function playAlertTone(volumePercent = 75) {
  const vol = Math.max(0, Math.min(100, Number(volumePercent) || 0)) / 100;
  if (vol <= 0) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.16 * vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch (_) {}
}

export function speakAlert(text, enabled, volumePercent = 80) {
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
