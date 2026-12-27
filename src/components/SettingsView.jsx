import React from 'react';
import buildVersion from '../data/buildVersion.json';
import { buildAlertLines, playAlertTone, previewVoiceClip, stopVoicePlayback } from '../utils/media';
import { MIN } from '../utils/time';

const BUILD_VERSION_STR = `${Number(buildVersion?.major) || 1}.${String(Number(buildVersion?.minor) || 0).padStart(2, '0')}.${String(Number(buildVersion?.patch) || 0).padStart(3, '0')}`;

const ALERT_DURATION_OPTIONS = [
  { sec: 3, label: '3초' },
  { sec: 5, label: '5초' },
  { sec: 10, label: '10초' },
  { sec: 30, label: '30초' },
  { sec: 60, label: '1분' }
];

const CUT_MISS_DURATION_OPTIONS = [
  { sec: 15, label: '15초' },
  { sec: 30, label: '30초' },
  { sec: 60, label: '1분' },
  { sec: 120, label: '2분' },
  { sec: 180, label: '3분' },
  { sec: 300, label: '5분' }
];

const ALERT_CHIPS = [
  { min: 0, label: '등장' },
  { min: 1, label: '1분' },
  { min: 2, label: '2분' },
  { min: 3, label: '3분' },
  { min: 5, label: '5분' }
];

const PRE_ALERT_OPTIONS = [
  { sec: 1, label: '-1초' },
  { sec: 3, label: '-3초' },
  { sec: 5, label: '-5초' },
  { sec: 10, label: '-10초' },
  { sec: 0, label: 'OFF' }
];

const DELAY_ALERT_OPTIONS = [
  { min: 60, label: '1시간(미만)' },
  { min: 120, label: '2시간(미만)' },
  { min: 0, label: 'OFF' }
];

const VOICE_SPEED_OPTIONS = [
  { val: 0, label: '느림' },
  { val: 25, label: '보통' },
  { val: 50, label: '빠름' }
];

export default function SettingsView({
  settings,
  sampleBoss,
  iconSrc,
  onUpdateSettings,
  onTestAlert
}) {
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

  return (
    <div className="settings-wrap">
      <div className="setting-group">
        <div className="setting-row">
          <span className="setting-title">보스등장 알림</span>
          <div className="setting-control">
            {ALERT_CHIPS.map((c) => (
              <button
                key={c.min}
                type="button"
                className={`chip-toggle${settings.alertMins[c.min] ? ' active' : ''}`}
                onClick={() => toggleAlertMin(c.min)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">보스등장 미리 알림</span>
          <div className="setting-control">
            {PRE_ALERT_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                className={`chip-toggle${(settings.preAlertSec ?? 0) === opt.sec ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ preAlertSec: opt.sec })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">보스등장 대기 알림</span>
          <div className="setting-control">
            {DELAY_ALERT_OPTIONS.map((opt) => (
              <button
                key={opt.min}
                type="button"
                className={`chip-toggle${(settings.delayAlertMin ?? 0) === opt.min ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ delayAlertMin: opt.min })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="setting-group">
        <div className="setting-row">
          <span className="setting-title">알림 영역</span>
          <div className="setting-control">
            <button
              type="button"
              className={`chip-toggle${alertArea.browser ? ' active' : ''}`}
              onClick={() => toggleAlertArea('browser')}
            >
              브라우저
            </button>
            <button
              type="button"
              className={`chip-toggle${alertArea.system ? ' active' : ''}`}
              onClick={() => toggleAlertArea('system')}
            >
              시스템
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
          <span className="setting-title">알림 표시 내용</span>
          <div className="setting-control">
            <div className="seg-group">
              <button
                type="button"
                className={`seg-btn${settings.alertContent === 'remain' ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ alertContent: 'remain' })}
              >
                남은시간
              </button>
              <button
                type="button"
                className={`seg-btn${settings.alertContent === 'full' ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ alertContent: 'full' })}
              >
                보스이름+남은시간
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
              미리보기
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
                <span className="btn btn-cut toast-action-btn">컷</span>
                <span className="btn btn-miss toast-action-btn">멍</span>
              </div>
            )}
          </div>
        </div>

        <div className={`setting-row${isAlertDurationDisabled ? ' is-disabled-row' : ''}`}>
          <span className="setting-title">알림 표시 시간</span>
          <div className="setting-control">
            {ALERT_DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                disabled={isAlertDurationDisabled}
                className={`chip-toggle${(settings.alertDurationSec ?? 10) === opt.sec ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ alertDurationSec: opt.sec })}
              >
                {opt.label}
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
                자동
              </button>
              <span className="fast-hover-tooltip" role="tooltip">
                보스 동시 등장 시 음성 재생이 끝날 때까지 팝업창이 유지됩니다
              </span>
            </span>
          </div>
        </div>

        <div className={`setting-row${isAlertAreaOff ? ' is-disabled-row' : ''}`}>
          <span className="setting-title">컷멍 표시 시간</span>
          <div className="setting-control">
            {CUT_MISS_DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                disabled={isAlertAreaOff}
                className={`chip-toggle${(settings.cutMissDurationSec ?? 60) === opt.sec ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ cutMissDurationSec: opt.sec })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-title">알림 소리</span>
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
          <span className="setting-title">음성 알림</span>
          <div className="setting-control">
            <span className={`auto-chip-wrap${settings.voice ? '' : ' dimmed'}`}>
              <button
                type="button"
                className={`chip-toggle${settings.focusDucking ? ' active' : ''}`}
                onClick={() => onUpdateSettings({ focusDucking: !settings.focusDucking })}
              >
                집중 모드
              </button>
              <span className="fast-hover-tooltip align-left" role="tooltip">
                음성 알림 재생 시 다른 알림 소리를 줄이고 음성을 강조하는 사운드 더킹
              </span>
            </span>
            <div className={`seg-group${settings.voice ? '' : ' dimmed'}`}>
              {VOICE_SPEED_OPTIONS.map((sp) => (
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
          <span className="setting-title">글자 크기</span>
          <div className="seg-group">
            {[
              { val: 'sm', label: '작게' },
              { val: 'md', label: '보통' },
              { val: 'lg', label: '크게' }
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
          <span className="setting-title">테마 설정</span>
          <div className="seg-group">
            <button
              type="button"
              className={`seg-btn${settings.theme === 'dark' ? ' active' : ''}`}
              onClick={() => onUpdateSettings({ theme: 'dark' })}
            >
              다크모드
            </button>
            <button
              type="button"
              className={`seg-btn${settings.theme === 'spreadsheet' ? ' active' : ''}`}
              onClick={() => onUpdateSettings({ theme: 'spreadsheet' })}
            >
              스프레드시트
            </button>
          </div>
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
