import React, { useEffect, useState } from 'react';
import { minutesToHHMM, normalizeDurationHHMM } from '../utils/time';

const GRADES = [
  { value: 'mythic', label: '신화', varName: 'var(--grade-mythic)' },
  { value: 'legend', label: '전설', varName: 'var(--grade-legend)' },
  { value: 'heroic', label: '영웅', varName: 'var(--grade-heroic)' },
  { value: 'rare', label: '희귀', varName: 'var(--grade-rare)' }
];

const CATEGORIES = [
  { value: 'mainland', label: '본토', color: '#94A3B8' },
  { value: 'world', label: '월드', color: '#CBD5E1' },
  { value: 'regular', label: '정기', color: '#7DD3FC' },
  { value: 'event', label: '이벤트', color: '#7DD3FC' },
  { value: 'rift', label: '균열', color: '#FCD34D' }
];

export default function BossSettingsModal({ boss, onConfirm, onDelete, onClose }) {
  const [name, setName] = useState('');
  const [prob, setProb] = useState('100');
  const [grade, setGrade] = useState('heroic');
  const [category, setCategory] = useState('mainland');
  const [initialDelay, setInitialDelay] = useState('00:00');
  const [respawnTime, setRespawnTime] = useState('04:00');

  useEffect(() => {
    if (!boss) return;
    setName(boss.name);
    setProb(String(boss.prob));
    setGrade(boss.isGradeUnset ? '' : boss.grade || 'heroic');
    setCategory(boss.category || (boss.isWorldBoss ? 'world' : 'mainland'));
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

  const handleConfirm = () => {
    if (!boss) return;
    const parsedProb = parseInt(prob, 10);
    onConfirm(boss.id, {
      name: name.trim() || boss.name,
      prob: Number.isNaN(parsedProb) ? 100 : Math.min(100, Math.max(1, parsedProb)),
      grade: grade || '',
      isGradeUnset: !grade,
      category,
      isWorldBoss: category === 'world',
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
          <span className="modal-title">보스 설정</span>
        </div>

        <div className="modal-form">
          <div className="modal-row-2">
            <div className="modal-field">
              <label className="field-label" htmlFor="mBossName">보스 이름</label>
              <input
                className="modal-input"
                id="mBossName"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="보스명"
              />
            </div>
            <div className="modal-field">
              <label className="field-label" htmlFor="mBossProb">젠 확률 (%)</label>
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
            <span className="field-label">보스 카테고리</span>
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
                    {c.label}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="modal-field">
            <span className="field-label">보스 등급</span>
            <div className="grade-radios">
              {GRADES.map((g) => (
                <label key={g.value} className="grade-radio-label" style={{ '--radio-color': g.varName }}>
                  <input
                    type="radio"
                    name="mGrade"
                    value={g.value}
                    checked={grade === g.value}
                    onChange={() => setGrade(g.value)}
                  />
                  <span className="grade-radio-pill">
                    <span className="grade-dot" data-grade={g.value} />
                    {g.label}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="modal-row-2">
            <div className="modal-field">
              <label className="field-label" htmlFor="mInitialDelay">최초 등장시간 (HH:MM)</label>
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
              <label className="field-label" htmlFor="mRespawnTime">등장 주기 (HH:MM)</label>
              <input
                className="modal-input tabular"
                id="mRespawnTime"
                type="text"
                maxLength={5}
                value={respawnTime}
                onChange={(e) => setRespawnTime(e.target.value)}
                onBlur={() => setRespawnTime(minutesToHHMM(Math.max(1, normalizeDurationHHMM(respawnTime, 240))))}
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
            삭제
          </button>
          <div className="modal-actions-right">
            <button className="btn" type="button" style={{ height: '32px' }} onClick={onClose}>
              취소
            </button>
            <button className="btn btn-primary" type="button" onClick={handleConfirm}>
              확인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
