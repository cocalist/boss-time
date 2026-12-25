import React from 'react';
import { buildAlertLines, playAlertTone } from '../utils/media';
import { MIN } from '../utils/time';

const ALERT_CHIPS = [
  { min: 0, label: '등장' },
  { min: 1, label: '1분' },
  { min: 2, label: '2분' },
  { min: 3, label: '3분' },
  { min: 5, label: '5분' }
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
  const { line1, line2 } = buildAlertLines(previewTarget, 5, settings.alertContent);

  const toggleAlertMin = (m) => {
    onUpdateSettings({
      alertMins: {
        ...settings.alertMins,
        [m]: !settings.alertMins[m]
      }
    });
  };

  return (
    <div className="settings-wrap">
      <div className="setting-group">
        <div className="setting-row">
          <span className="setting-title">등장 알림 (윈도우 팝업)</span>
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
            <button className="btn" type="button" onClick={onTestAlert}>
              미리보기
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
                남은시간 + 보스이름(젠확률)
              </button>
            </div>
          </div>
        </div>

        <div className="win-toast-preview">
          <div className="win-toast-card">
            <div className="win-toast-icon">
              <img src={iconSrc} alt="" />
            </div>
            <div className="win-toast-text">
              <div className="win-toast-title">BOSS TIME</div>
              <div className="win-toast-line">{line1}</div>
              <div className="win-toast-line sub">{line2}</div>
            </div>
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
            <div className={`vol-control${settings.voice ? '' : ' dimmed'}`}>
              <input
                className="vol-slider"
                type="range"
                min="0"
                max="100"
                value={settings.voiceVolume}
                onChange={(e) => onUpdateSettings({ voiceVolume: Number(e.target.value) })}
              />
              <span className="vol-num tabular">{settings.voiceVolume}</span>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.voice}
                onChange={(e) => onUpdateSettings({ voice: e.target.checked })}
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
    </div>
  );
}
