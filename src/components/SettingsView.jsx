import React from 'react';
import buildVersion from '../data/buildVersion.json';
import { useT } from '../i18n/translations';
import {
  buildAlertLines,
  playAlertTone,
  previewVoiceClip,
  setFocusDucking,
  stopVoicePlayback
} from '../utils/media';
import { MIN, normalizeHHMM } from '../utils/time';

const BUILD_VERSION_STR = `${Number(buildVersion?.major) || 1}.${String(Number(buildVersion?.minor) || 0).padStart(2, '0')}.${String(Number(buildVersion?.patch) || 0).padStart(3, '0')}`;

const ALERT_CHIPS = [
  { min: 0, labelKo: '등장', labelEn: 'Spawn' },
  { min: 1, labelKo: '1분', labelEn: '1m' },
  { min: 2, labelKo: '2분', labelEn: '2m' },
  { min: 3, labelKo: '3분', labelEn: '3m' },
  { min: 5, labelKo: '5분', labelEn: '5m' }
];

const PRE_ALERT_OPTIONS = [
  { sec: 1, labelKo: '-1초', labelEn: '-1s' },
  { sec: 3, labelKo: '-3초', labelEn: '-3s' },
  { sec: 5, labelKo: '-5초', labelEn: '-5s' },
  { sec: 10, labelKo: '-10초', labelEn: '-10s' },
  { sec: 0, labelKo: 'OFF', labelEn: 'OFF' }
];

const DELAY_ALERT_OPTIONS = [
  { min: 60, labelKo: '1시간(미만)', labelEn: '< 1h' },
  { min: 120, labelKo: '2시간(미만)', labelEn: '< 2h' },
  { min: 0, labelKo: 'OFF', labelEn: 'OFF' }
];

const ALERT_DURATION_OPTIONS = [
  { sec: 3, labelKo: '3초', labelEn: '3s' },
  { sec: 5, labelKo: '5초', labelEn: '5s' },
  { sec: 10, labelKo: '10초', labelEn: '10s' },
  { sec: 30, labelKo: '30초', labelEn: '30s' },
  { sec: 60, labelKo: '1분', labelEn: '1m' }
];

const CUT_MISS_DURATION_OPTIONS = [
  { sec: 15, labelKo: '15초', labelEn: '15s' },
  { sec: 30, labelKo: '30초', labelEn: '30s' },
  { sec: 60, labelKo: '1분', labelEn: '1m' },
  { sec: 120, labelKo: '2분', labelEn: '2m' },
  { sec: 180, labelKo: '3분', labelEn: '3m' },
  { sec: 300, labelKo: '5분', labelEn: '5m' }
];

export default function SettingsView({
  settings,
  sampleBoss,
  iconSrc,
  onUpdateSettings,
  onResetSettings,
  onTestAlert,
  onOpenTutorial
}) {
  const lang = settings.lang || 'ko';
  const t = useT(lang);
  const isEn = lang === 'en';

  const previewTarget = sampleBoss || {
    name: '오르펜',
    prob: 100,
    region: '포자의 바다',
    nextSpawnAt: Date.now() + 5 * MIN
  };
  const previewMin = [0, 1, 2, 3, 5].find((m) => settings.alertMins[m]) ?? 5;
  const { line1, line2 } = buildAlertLines(previewTarget, previewMin, settings.alertContent);

  const toggleAlertMin = (m) => {
    onUpdateSettings({
      alertMins: {
        ...settings.alertMins,
        [m]: !settings.alertMins[m]
      }
    });
  };

  const alertArea = settings.alertArea || { browser: true, system: true };
  const isAlertAreaOff = !alertArea.browser && !alertArea.system;
  const isAlertContentOff = settings.alertContent === 'off';
  const isAlertDurationDisabled = isAlertContentOff || isAlertAreaOff;

  const toggleAlertArea = (key) => {
    const nextVal = !alertArea[key];
    onUpdateSettings({
      alertArea: {
        ...alertArea,
        [key]: nextVal
      }
    });
    if (
      key === 'system' &&
      nextVal &&
      typeof window !== 'undefined' &&
      window.location.protocol !== 'file:' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      Notification.requestPermission().catch(() => {});
    }
  };

  const turnOffAlertArea = () => {
    onUpdateSettings({
      alertArea: { browser: false, system: false }
    });
  };

  const voiceSpeedOptions = [
    { val: 0, label: t.slow },
    { val: 25, label: t.normal },
    { val: 50, label: t.fast }
  ];

  return (
    <div className="settings-wrap">
      <div className="setting-group">
        <div className="setting-row">
          <span className="setting-title">{t.setBossAlert}</span>
          <div className="setting-control">
            {ALERT_CHIPS.map((c) => (
              <button
                key={c.min}
                type="button"
                className={`chip-toggle${settings.alertMins[c.min] ? ' active' : ''}`}
                onClick={() => toggleAlertMin(c.min)}
              >
                {isEn ? c.labelEn : c.labelKo}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setPreAlert}</span>
          <div className="setting-control">
            {PRE_ALERT_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                className={`chip-toggle${(settings.preAlertSec ?? 0) === opt.sec ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ preAlertSec: opt.sec })}
              >
                {isEn ? opt.labelEn : opt.labelKo}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setDelayAlert}</span>
          <div className="setting-control">
            {DELAY_ALERT_OPTIONS.map((opt) => (
              <button
                key={opt.min}
                type="button"
                className={`chip-toggle${(settings.delayAlertMin ?? 0) === opt.min ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ delayAlertMin: opt.min })}
              >
                {isEn ? opt.labelEn : opt.labelKo}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="setting-group">
        <div className="setting-row">
          <span className="setting-title">{t.setAlertArea}</span>
          <div className="setting-control">
            <button
              type="button"
              className={`chip-toggle${alertArea.browser ? ' active' : ''}`}
              onClick={() => toggleAlertArea('browser')}
            >
              {t.browser}
            </button>
            <button
              type="button"
              className={`chip-toggle${alertArea.system ? ' active' : ''}`}
              onClick={() => toggleAlertArea('system')}
            >
              {t.system}
            </button>
            <button
              type="button"
              className={`chip-toggle${isAlertAreaOff ? ' active' : ''}`}
              onClick={turnOffAlertArea}
            >
              OFF
            </button>
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setAlertContent}</span>
          <div className="setting-control">
            <div className="seg-group">
              <button
                type="button"
                className={`seg-btn${settings.alertContent === 'remain' ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ alertContent: 'remain' })}
              >
                {t.remainOnly}
              </button>
              <button
                type="button"
                className={`seg-btn${settings.alertContent === 'full' ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ alertContent: 'full' })}
              >
                {t.bossAndRemain}
              </button>
              <button
                type="button"
                className={`seg-btn${settings.alertContent === 'off' ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ alertContent: 'off' })}
              >
                OFF
              </button>
            </div>
            <button className="btn" type="button" onClick={() => onTestAlert(previewMin)}>
              {t.preview}
            </button>
          </div>
        </div>

        <div className="win-toast-preview">
          <div className="win-toast-card" style={isAlertAreaOff ? { opacity: 0.42 } : undefined}>
            <div className="win-toast-top">
              <div className="win-toast-icon">
                <img src={iconSrc} alt="" />
              </div>
              <div className="win-toast-text">
                <div className="win-toast-title">BOSS TIME</div>
                {line1 && <div className="win-toast-line">{line1}</div>}
                {line2 && <div className="win-toast-line sub">{line2}</div>}
              </div>
            </div>
            {previewMin === 0 && (
              <div className="win-toast-actions">
                <span className="btn btn-cut toast-action-btn">{t.cut}</span>
                <span className="btn btn-miss toast-action-btn">{t.miss}</span>
              </div>
            )}
          </div>
        </div>

        <div className={`setting-row${isAlertDurationDisabled ? ' is-disabled-row' : ''}`}>
          <span className="setting-title">{t.setAlertDuration}</span>
          <div className="setting-control">
            {ALERT_DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                disabled={isAlertDurationDisabled}
                className={`chip-toggle${(settings.alertDurationSec ?? 10) === opt.sec ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ alertDurationSec: opt.sec })}
              >
                {isEn ? opt.labelEn : opt.labelKo}
              </button>
            ))}
            <span className="auto-chip-wrap">
              <button
                type="button"
                disabled={isAlertDurationDisabled}
                className={`chip-toggle${settings.alertDurationAuto ? ' active' : ''}`}
                onClick={() =>
                  onUpdateSettings({ alertDurationAuto: !settings.alertDurationAuto })
                }
              >
                {t.auto}
              </button>
              <span className="fast-hover-tooltip" role="tooltip">
                {isEn
                  ? 'Keeps popup visible until simultaneous boss voice playback finishes'
                  : '보스 동시 등장 시 음성 재생이 끝날 때까지 팝업창이 유지됩니다'}
              </span>
            </span>
          </div>
        </div>

        <div className={`setting-row${isAlertAreaOff ? ' is-disabled-row' : ''}`}>
          <span className="setting-title">{t.setCutMissDuration}</span>
          <div className="setting-control">
            {CUT_MISS_DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                disabled={isAlertAreaOff}
                className={`chip-toggle${(settings.cutMissDurationSec ?? 60) === opt.sec ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ cutMissDurationSec: opt.sec })}
              >
                {isEn ? opt.labelEn : opt.labelKo}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setDnd}</span>
          <div className="setting-control">
            <div className={`dnd-range-group${settings.dndEnabled ? '' : ' dimmed'}`}>
              <input
                type="time"
                className="dnd-time-input tabular"
                value={settings.dndStart || '00:00'}
                disabled={!settings.dndEnabled}
                onChange={(e) =>
                  onUpdateSettings({
                    dndStart: normalizeHHMM(e.target.value, settings.dndStart || '00:00')
                  })
                }
              />
              <span className="dnd-tilde">~</span>
              <input
                type="time"
                className="dnd-time-input tabular"
                value={settings.dndEnd || '07:00'}
                disabled={!settings.dndEnabled}
                onChange={(e) =>
                  onUpdateSettings({
                    dndEnd: normalizeHHMM(e.target.value, settings.dndEnd || '07:00')
                  })
                }
              />
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={Boolean(settings.dndEnabled)}
                onChange={(e) => onUpdateSettings({ dndEnabled: e.target.checked })}
              />
              <span className="toggle-track" />
            </label>
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setSound}</span>
          <div className="setting-control">
            <div className={`vol-control${settings.sound ? '' : ' dimmed'}`}>
              <input
                className="vol-slider"
                type="range"
                min="0"
                max="100"
                value={settings.soundVolume}
                onChange={(e) => onUpdateSettings({ soundVolume: Number(e.target.value) })}
                onMouseUp={() => {
                  if (settings.sound) playAlertTone(settings.soundVolume);
                }}
                onTouchEnd={() => {
                  if (settings.sound) playAlertTone(settings.soundVolume);
                }}
              />
              <span className="vol-num tabular">{settings.soundVolume}</span>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.sound}
                onChange={(e) => {
                  const checked = e.target.checked;
                  onUpdateSettings({ sound: checked });
                  if (checked) playAlertTone(settings.soundVolume);
                }}
              />
              <span className="toggle-track" />
            </label>
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setVoice}</span>
          <div className="setting-control">
            <span className={`auto-chip-wrap${settings.voice ? '' : ' dimmed'}`}>
              <button
                type="button"
                className={`chip-toggle${settings.focusDucking ? ' active' : ''}`}
                onClick={() => {
                  const nextFocus = !settings.focusDucking;
                  setFocusDucking(nextFocus);
                  onUpdateSettings({ focusDucking: nextFocus });
                  if (settings.voice) {
                    if (settings.sound) playAlertTone(settings.soundVolume);
                    previewVoiceClip({
                      bossName: previewTarget.name,
                      minutesLeft: previewMin,
                      contentMode: settings.alertContent === 'off' ? 'full' : settings.alertContent,
                      speed: settings.voiceSpeed ?? 25,
                      volume: settings.voiceVolume,
                      fallbackText:
                        previewMin === 0
                          ? `${previewTarget.name}, 등장했습니다.`
                          : `${previewTarget.name}, 등장시간 ${previewMin}분 남았습니다.`
                    });
                  }
                }}
              >
                {t.focusMode}
              </button>
              <span className="fast-hover-tooltip align-left" role="tooltip">
                {isEn
                  ? 'Sound ducking lowers other alert sounds and boosts voice clarity'
                  : '음성 알림 재생 시 다른 알림 소리를 줄이고 음성을 강조하는 사운드 더킹'}
              </span>
            </span>
            <div className={`seg-group${settings.voice ? '' : ' dimmed'}`}>
              {voiceSpeedOptions.map((sp) => (
                <button
                  key={sp.val}
                  type="button"
                  className={`seg-btn${(settings.voiceSpeed ?? 25) === sp.val ? ' active' : ''}`}
                  onClick={() => {
                    onUpdateSettings({ voiceSpeed: sp.val });
                    if (settings.voice) {
                      previewVoiceClip({
                        bossName: previewTarget.name,
                        minutesLeft: previewMin,
                        contentMode: settings.alertContent === 'off' ? 'full' : settings.alertContent,
                        speed: sp.val,
                        volume: settings.voiceVolume,
                        fallbackText:
                          previewMin === 0
                            ? `${previewTarget.name}, 등장했습니다.`
                            : `${previewTarget.name}, 등장시간 ${previewMin}분 남았습니다.`
                      });
                    }
                  }}
                >
                  {sp.label}
                </button>
              ))}
            </div>
            <div className={`vol-control${settings.voice ? '' : ' dimmed'}`}>
              <input
                className="vol-slider"
                type="range"
                min="0"
                max="100"
                value={settings.voiceVolume}
                onChange={(e) => onUpdateSettings({ voiceVolume: Number(e.target.value) })}
                onPointerUp={(e) => {
                  const volVal = Number(e.currentTarget.value);
                  if (settings.voice) {
                    previewVoiceClip({
                      bossName: previewTarget.name,
                      minutesLeft: previewMin,
                      contentMode: settings.alertContent === 'off' ? 'full' : settings.alertContent,
                      speed: settings.voiceSpeed ?? 25,
                      volume: volVal,
                      fallbackText:
                        previewMin === 0
                          ? `${previewTarget.name}, 등장했습니다.`
                          : `${previewTarget.name}, 등장시간 ${previewMin}분 남았습니다.`
                    });
                  }
                }}
              />
              <span className="vol-num tabular">{settings.voiceVolume}</span>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.voice}
                onChange={(e) => {
                  const checked = e.target.checked;
                  onUpdateSettings({ voice: checked });
                  if (!checked) {
                    stopVoicePlayback();
                  } else {
                    previewVoiceClip({
                      bossName: previewTarget.name,
                      minutesLeft: previewMin,
                      contentMode: settings.alertContent === 'off' ? 'full' : settings.alertContent,
                      speed: settings.voiceSpeed ?? 25,
                      volume: settings.voiceVolume,
                      fallbackText:
                        previewMin === 0
                          ? `${previewTarget.name}, 등장했습니다.`
                          : `${previewTarget.name}, 등장시간 ${previewMin}분 남았습니다.`
                    });
                  }
                }}
              />
              <span className="toggle-track" />
            </label>
          </div>
        </div>
      </div>

      <div className="setting-group">
        <div className="setting-row">
          <span className="setting-title">{t.setFontSize}</span>
          <div className="seg-group">
            {[
              { val: 'sm', label: t.small },
              { val: 'md', label: t.medium },
              { val: 'lg', label: t.large }
            ].map((f) => (
              <button
                key={f.val}
                type="button"
                className={`seg-btn${settings.fontSize === f.val ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ fontSize: f.val })}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setTheme}</span>
          <div className="seg-group">
            <button
              type="button"
              className={`seg-btn${settings.theme === 'dark' ? ' active' : ''}`}
              onClick={() => onUpdateSettings({ theme: 'dark' })}
            >
              {t.darkMode}
            </button>
            <button
              type="button"
              className={`seg-btn${settings.theme === 'spreadsheet' ? ' active' : ''}`}
              onClick={() => onUpdateSettings({ theme: 'spreadsheet' })}
            >
              {t.spreadsheetMode}
            </button>
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">{t.setLanguage}</span>
          <div className="seg-group">
            <button
              type="button"
              className={`seg-btn${lang === 'ko' ? ' active' : ''}`}
              onClick={() => onUpdateSettings({ lang: 'ko' })}
            >
              한국어
            </button>
            <button
              type="button"
              className={`seg-btn${lang === 'en' ? ' active' : ''}`}
              onClick={() => onUpdateSettings({ lang: 'en' })}
            >
              English
            </button>
          </div>
        </div>

        <div className="setting-row setting-row-actions">
          <button
            type="button"
            className="btn"
            onClick={onResetSettings}
          >
            {lang === 'en' ? 'Reset' : '초기화'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={onOpenTutorial}
          >
            {lang === 'en' ? 'Open Tutorial' : '튜토리얼 다시 보기'}
          </button>
        </div>
      </div>

      <div className="build-version-wrap">
        <span className="build-version-badge tabular" data-text={BUILD_VERSION_STR}>
          {BUILD_VERSION_STR}
        </span>
      </div>
    </div>
  );
}
