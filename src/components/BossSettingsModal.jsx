import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/translations';
import {
  formatDateISO,
  minutesToHHMM,
  normalizeDurationHHMM,
  parseFixedTimesList
} from '../utils/time';

const WEEKDAYS = [
  { day: 1, ko: '월', en: 'Mon' },
  { day: 2, ko: '화', en: 'Tue' },
  { day: 3, ko: '수', en: 'Wed' },
  { day: 4, ko: '목', en: 'Thu' },
  { day: 5, ko: '금', en: 'Fri' },
  { day: 6, ko: '토', en: 'Sat' },
  { day: 0, ko: '일', en: 'Sun' }
];

const GRADES = [
  { value: 'mythic', labelKo: '신화', labelEn: 'Mythic', varName: 'var(--grade-mythic)' },
  { value: 'legend', labelKo: '전설', labelEn: 'Legend', varName: 'var(--grade-legend)' },
  { value: 'heroic', labelKo: '영웅', labelEn: 'Heroic', varName: 'var(--grade-heroic)' },
  { value: 'rare', labelKo: '희귀', labelEn: 'Rare', varName: 'var(--grade-rare)' }
];

const CATEGORIES = [
  { value: 'mainland', labelKey: 'catMainland', color: '#94A3B8' },
  { value: 'world', labelKey: 'catWorld', color: '#CBD5E1' },
  { value: 'regular', labelKey: 'catRegular', color: '#7DD3FC' },
  { value: 'event', labelKey: 'catEvent', color: '#7DD3FC' },
  { value: 'rift', labelKey: 'catRift', color: '#FCD34D' }
];

export default function BossSettingsModal({
  boss,
  lang = 'ko',
  onConfirm,
  onDelete,
  onClose
}) {
  const t = useT(lang);
  const [name, setName] = useState('');
  const [prob, setProb] = useState('100');
  const [grade, setGrade] = useState('heroic');
  const [category, setCategory] = useState('mainland');
  const [eventStartDate, setEventStartDate] = useState('');
  const [eventEndDate, setEventEndDate] = useState('');
  const [fixedTimes, setFixedTimes] = useState('');
  const [fixedDays, setFixedDays] = useState([]);
  const [initialDelay, setInitialDelay] = useState('00:00');
  const [respawnTime, setRespawnTime] = useState('04:00');

  const isFixedTimeCategory =
    category === 'regular' || category === 'event' || category === 'rift';

  const startDateRef = useRef(null);
  const endDateRef = useRef(null);

  useEffect(() => {
    if (!boss) return;
    const todayIso = formatDateISO(Date.now());
    const twoWeeksIso = formatDateISO(Date.now() + 14 * 86400 * 1000);
    setName(boss.name);
    setProb(String(boss.prob));
    setGrade(boss.isGradeUnset ? '' : boss.grade || 'heroic');
    const cat = boss.category || (boss.isWorldBoss ? 'world' : 'mainland');
    setCategory(cat);
    setEventStartDate(boss.eventStartDate || todayIso);
    setEventEndDate(boss.eventEndDate || twoWeeksIso);
    setFixedTimes(
      boss.fixedSpawnTimes || (cat === 'regular' ? '12:00, 20:00' : cat === 'rift' ? '21:00' : '')
    );
    setFixedDays(Array.isArray(boss.fixedSpawnDays) ? boss.fixedSpawnDays : []);
    setInitialDelay(minutesToHHMM(boss.initialDelayMin));
    setRespawnTime(minutesToHHMM(boss.respawnMin));
  }, [boss]);

  useEffect(() => {
    if (!boss) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [boss, onClose]);

  const openPicker = (ref) => {
    if (!ref.current) return;
    if (typeof ref.current.showPicker === 'function') {
      try {
        ref.current.showPicker();
        return;
      } catch (_) {}
    }
    ref.current.click();
  };

  const toggleWeekday = (dayVal) => {
    setFixedDays((prev) =>
      prev.includes(dayVal) ? prev.filter((d) => d !== dayVal) : [...prev, dayVal]
    );
  };

  const handleConfirm = () => {
    if (!boss) return;
    const parsedProb = parseInt(prob, 10);
    const cleanedFixed = isFixedTimeCategory ? parseFixedTimesList(fixedTimes).join(', ') : '';
    onConfirm(boss.id, {
      name: name.trim() || boss.name,
      prob: Number.isNaN(parsedProb) ? 100 : Math.min(100, Math.max(1, parsedProb)),
      grade: grade || '',
      isGradeUnset: !grade,
      category,
      isWorldBoss: category === 'world',
      eventStartDate: category === 'event' ? eventStartDate : '',
      eventEndDate: category === 'event' ? eventEndDate : '',
      fixedSpawnTimes: cleanedFixed,
      fixedSpawnDays: category === 'rift' ? fixedDays : [],
      initialDelayMin: normalizeDurationHHMM(initialDelay, boss.initialDelayMin),
      respawnMin: Math.max(1, normalizeDurationHHMM(respawnTime, boss.respawnMin))
    });
  };

  return (
    <div
      className={`modal-backdrop${boss ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-glass" role="dialog" aria-modal="true">
        <div className="modal-header">
          <span className="modal-title">{t.bossSettings}</span>
        </div>

        <div className="modal-form">
          <div className="modal-row-2">
            <div className="modal-field">
              <label className="field-label" htmlFor="mBossName">
                {t.bossName}
              </label>
              <input
                className="modal-input"
                id="mBossName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.bossName}
              />
            </div>
            <div className="modal-field">
              <label className="field-label" htmlFor="mBossProb">
                {t.spawnProb}
              </label>
              <input
                className="modal-input tabular"
                id="mBossProb"
                type="number"
                min="1"
                max="100"
                value={prob}
                onChange={(e) => setProb(e.target.value)}
                placeholder="100"
              />
            </div>
          </div>

          <div className="modal-field">
            <span className="field-label">{t.bossCategory}</span>
            <div className="category-radios">
              {CATEGORIES.map((c) => (
                <label
                  key={c.value}
                  className="grade-radio-label"
                  style={{ '--radio-color': c.color }}
                >
                  <input
                    type="radio"
                    name="mCategory"
                    value={c.value}
                    checked={category === c.value}
                    onChange={() => setCategory(c.value)}
                  />
                  <span className="grade-radio-pill category-radio-pill">
                    <span className="cat-dot" style={{ background: c.color }} />
                    {t[c.labelKey]}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {isFixedTimeCategory && (
            <div className="modal-field fixed-spawn-field">
              <label className="field-label" htmlFor="mFixedTimes">
                {lang === 'en' ? 'Fixed Spawn Time (HH:MM)' : '정해진 등장시간 (HH:MM, 쉼표 구분)'}
              </label>
              <input
                className="modal-input tabular"
                id="mFixedTimes"
                type="text"
                value={fixedTimes}
                onChange={(e) => setFixedTimes(e.target.value)}
                onBlur={() => {
                  const list = parseFixedTimesList(fixedTimes);
                  if (list.length > 0) setFixedTimes(list.join(', '));
                }}
                placeholder="12:00, 20:00"
              />
              {category === 'rift' && (
                <div className="weekday-chip-row">
                  {WEEKDAYS.map((w) => (
                    <button
                      key={w.day}
                      type="button"
                      className={`weekday-chip${fixedDays.includes(w.day) ? ' active' : ''}`}
                      onClick={() => toggleWeekday(w.day)}
                    >
                      {lang === 'en' ? w.en : w.ko}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {category === 'event' && (
            <div className="modal-field event-period-field">
              <span className="field-label">{t.eventPeriod}</span>
              <div className="event-date-range">
                <button
                  type="button"
                  className="date-picker-btn event-date-btn"
                  onClick={() => openPicker(startDateRef)}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span className="tabular">{eventStartDate || 'YYYY-MM-DD'}</span>
                  <input
                    ref={startDateRef}
                    className="date-native-hidden"
                    type="date"
                    tabIndex={-1}
                    value={eventStartDate}
                    onChange={(e) => setEventStartDate(e.target.value)}
                  />
                </button>
                <span className="event-date-tilde">~</span>
                <button
                  type="button"
                  className="date-picker-btn event-date-btn"
                  onClick={() => openPicker(endDateRef)}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span className="tabular">{eventEndDate || 'YYYY-MM-DD'}</span>
                  <input
                    ref={endDateRef}
                    className="date-native-hidden"
                    type="date"
                    tabIndex={-1}
                    value={eventEndDate}
                    onChange={(e) => setEventEndDate(e.target.value)}
                  />
                </button>
              </div>
            </div>
          )}

          <div className="modal-field">
            <span className="field-label">{t.bossGrade}</span>
            <div className="grade-radios">
              {GRADES.map((g) => (
                <label
                  key={g.value}
                  className="grade-radio-label"
                  style={{ '--radio-color': g.varName }}
                >
                  <input
                    type="radio"
                    name="mGrade"
                    value={g.value}
                    checked={grade === g.value}
                    onChange={() => setGrade(g.value)}
                  />
                  <span className="grade-radio-pill">
                    <span className="grade-dot" data-grade={g.value} />
                    {lang === 'en' ? g.labelEn : g.labelKo}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="modal-row-2">
            <div className="modal-field">
              <label className="field-label" htmlFor="mInitialDelay">
                {t.initialDelay}
              </label>
              <input
                className="modal-input tabular"
                id="mInitialDelay"
                type="text"
                maxLength={5}
                value={initialDelay}
                onChange={(e) => setInitialDelay(e.target.value)}
                onBlur={() => setInitialDelay(minutesToHHMM(normalizeDurationHHMM(initialDelay, 0)))}
                placeholder="00:00"
              />
            </div>
            <div className="modal-field">
              <label className="field-label" htmlFor="mRespawnTime">
                {t.respawnCycle}
              </label>
              <input
                className="modal-input tabular"
                id="mRespawnTime"
                type="text"
                maxLength={5}
                value={respawnTime}
                onChange={(e) => setRespawnTime(e.target.value)}
                onBlur={() =>
                  setRespawnTime(minutesToHHMM(Math.max(1, normalizeDurationHHMM(respawnTime, 240))))
                }
                placeholder="04:00"
              />
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button
            className="btn btn-danger"
            type="button"
            onClick={() => boss && onDelete(boss.id)}
          >
            {t.delete}
          </button>
          <div className="modal-actions-right">
            <button className="btn" type="button" style={{ height: '32px' }} onClick={onClose}>
              {t.cancel}
            </button>
            <button className="btn btn-primary" type="button" onClick={handleConfirm}>
              {t.confirm}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
