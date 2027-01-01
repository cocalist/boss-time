import React, { useEffect, useMemo, useState } from 'react';
import { pad } from '../utils/time';

const CALENDAR_STORAGE_KEY = 'boss_time_calendar_events_v1';

export const CALENDAR_CATEGORIES = [
  { id: 'master', labelKo: '마스터 던전', labelEn: 'Master Dungeon', color: '#A855F7' },
  { id: 'arena', labelKo: '아레나 던전', labelEn: 'Arena Dungeon', color: '#EF4444' },
  { id: 'invasion', labelKo: '침공전', labelEn: 'Invasion', color: '#F59E0B' },
  { id: 'siege_server', labelKo: '서버 공성전', labelEn: 'Server Siege', color: '#3B82F6' },
  { id: 'siege_world', labelKo: '월드 공성전', labelEn: 'World Siege', color: '#EAB308' },
  { id: 'siege_arena', labelKo: '아레나 공성전', labelEn: 'Arena Siege', color: '#EC4899' },
  { id: 'event', labelKo: '이벤트 · 작전', labelEn: 'Event / Ops', color: '#14B8A6' }
];

const CAT_MAP = Object.fromEntries(CALENDAR_CATEGORIES.map((c) => [c.id, c]));

function toIsoDate(year, month0, day) {
  return `${year}-${pad(month0 + 1)}-${pad(day)}`;
}

function parseIsoToUtcDay(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

// Seed realistic Lineage 2M monthly content timelines for the current month so commanders can plan immediately
function buildDefaultMonthEvents(year, month0) {
  const lastDay = new Date(year, month0 + 1, 0).getDate();
  const clamp = (d) => Math.max(1, Math.min(lastDay, d));
  const out = [];

  // Weekly Sunday Server Sieges & Bi-weekly World Sieges, Saturday Arena Sieges, Wednesday Invasions
  let sunCount = 0;
  let satCount = 0;
  for (let day = 1; day <= lastDay; day += 1) {
    const dow = new Date(year, month0, day).getDay();
    const iso = toIsoDate(year, month0, day);
    if (dow === 0) {
      sunCount += 1;
      out.push({
        id: `seed_siege_srv_${iso}`,
        title: '서버 공성전 (디온/기란/아덴)',
        category: 'siege_server',
        startDate: iso,
        endDate: iso,
        time: '20:00',
        memo: '혈맹 본대 19:40 집결 · 성문 타격조 배치'
      });
      if (sunCount % 2 === 1) {
        out.push({
          id: `seed_siege_wld_${iso}`,
          title: '월드 공성전 (아덴)',
          category: 'siege_world',
          startDate: iso,
          endDate: iso,
          time: '21:00',
          memo: '연합 지휘 음성 합류 · 수성/공성 로테이션'
        });
      }
    }
    if (dow === 6) {
      satCount += 1;
      if (satCount % 2 === 0) {
        out.push({
          id: `seed_siege_arn_${iso}`,
          title: '아레나 공성전 (인나드릴)',
          category: 'siege_arena',
          startDate: iso,
          endDate: iso,
          time: '21:00',
          memo: '아레나 공성 정예 파티 사전 편성'
        });
      }
    }
    if (dow === 3) {
      out.push({
        id: `seed_inv_${iso}`,
        title: '서버 침공전',
        category: 'invasion',
        startDate: iso,
        endDate: iso,
        time: '22:00',
        memo: '침공 게이트 오픈 10분 전 버프 대기'
      });
    }
  }

  // Multi-day timeline spans: Master Dungeon, Arena Dungeon, and Special Event
  out.push(
    {
      id: `seed_master_1_${year}_${month0}`,
      title: '마스터 던전 · 고대의 섬 시즌',
      category: 'master',
      startDate: toIsoDate(year, month0, clamp(2)),
      endDate: toIsoDate(year, month0, clamp(6)),
      time: '21:00',
      memo: '연합 동맹 라인 통제 구간 확인 및 보스 쟁 준비'
    },
    {
      id: `seed_arena_1_${year}_${month0}`,
      title: '아레나 던전 · 오만의 탑 매칭',
      category: 'arena',
      startDate: toIsoDate(year, month0, clamp(8)),
      endDate: toIsoDate(year, month0, clamp(13)),
      time: '20:30',
      memo: '상층부 보스 리젠 체크 · 파티별 텔레포트 담당 지정'
    },
    {
      id: `seed_master_2_${year}_${month0}`,
      title: '마스터 던전 · 신념의 탑',
      category: 'master',
      startDate: toIsoDate(year, month0, clamp(16)),
      endDate: toIsoDate(year, month0, clamp(20)),
      time: '21:30',
      memo: '핵심 보스 집중 공략 주간'
    },
    {
      id: `seed_arena_2_${year}_${month0}`,
      title: '아레나 던전 · 황혼의 은신처',
      category: 'arena',
      startDate: toIsoDate(year, month0, clamp(22)),
      endDate: toIsoDate(year, month0, clamp(27)),
      time: '21:00',
      memo: '연합 거점 방어 및 정산 분배 기준 사전 공유'
    },
    {
      id: `seed_evt_1_${year}_${month0}`,
      title: '이벤트 보스 · 아덴 광장 특별 출현',
      category: 'event',
      startDate: toIsoDate(year, month0, clamp(10)),
      endDate: toIsoDate(year, month0, clamp(17)),
      time: '12:00 / 20:00',
      memo: '전 혈맹원 참여 권장 · 이벤트 보상 수령'
    }
  );

  return out;
}

function loadInitialCalendarEvents() {
  const now = new Date();
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (_) {}
  return buildDefaultMonthEvents(now.getFullYear(), now.getMonth());
}

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarView({ lang = 'ko' }) {
  const today = useMemo(() => new Date(), []);
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0..11
  const [events, setEvents] = useState(() => loadInitialCalendarEvents());
  const [activeCat, setActiveCat] = useState('all');
  const [selectedDayIso, setSelectedDayIso] = useState(todayIso);
  const [modalEvent, setModalEvent] = useState(null); // null | draft object

  useEffect(() => {
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(events));
    } catch (_) {}
  }, [events]);

  const filteredEvents = useMemo(
    () => (activeCat === 'all' ? events : events.filter((e) => e.category === activeCat)),
    [events, activeCat]
  );

  // Build 6-week (or 5-week) calendar grid with multi-day spanning timeline bar lanes
  const weeks = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const weekCount = Math.ceil((startOffset + daysInMonth) / 7);

    const rows = [];
    for (let w = 0; w < weekCount; w += 1) {
      const days = [];
      for (let c = 0; c < 7; c += 1) {
        const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + w * 7 + c);
        days.push({
          iso: toIsoDate(d.getFullYear(), d.getMonth(), d.getDate()),
          dayNum: d.getDate(),
          inMonth: d.getMonth() === viewMonth,
          dow: c
        });
      }
      const weekStartDay = parseIsoToUtcDay(days[0].iso);
      const weekEndDay = parseIsoToUtcDay(days[6].iso);

      // Find all events intersecting this week and pack them into non-overlapping horizontal timeline lanes
      const intersecting = filteredEvents
        .map((ev) => {
          const sDay = parseIsoToUtcDay(ev.startDate);
          const eDay = Math.max(sDay, parseIsoToUtcDay(ev.endDate || ev.startDate));
          if (eDay < weekStartDay || sDay > weekEndDay) return null;
          const colStart = Math.max(0, sDay - weekStartDay);
          const colEnd = Math.min(6, eDay - weekStartDay);
          return {
            ev,
            colStart,
            colEnd,
            span: colEnd - colStart + 1,
            continuesLeft: sDay < weekStartDay,
            continuesRight: eDay > weekEndDay
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.colStart - b.colStart || b.span - a.span);

      const lanes = [];
      for (const seg of intersecting) {
        let placed = false;
        for (let l = 0; l < lanes.length; l += 1) {
          const conflict = lanes[l].some(
            (existing) => !(seg.colEnd < existing.colStart || seg.colStart > existing.colEnd)
          );
          if (!conflict) {
            lanes[l].push(seg);
            placed = true;
            break;
          }
        }
        if (!placed) lanes.push([seg]);
      }

      rows.push({ weekKey: days[0].iso, days, lanes });
    }
    return rows;
  }, [viewYear, viewMonth, filteredEvents]);

  const selectedDayEvents = useMemo(() => {
    const targetDay = parseIsoToUtcDay(selectedDayIso);
    return filteredEvents.filter((ev) => {
      const s = parseIsoToUtcDay(ev.startDate);
      const e = Math.max(s, parseIsoToUtcDay(ev.endDate || ev.startDate));
      return targetDay >= s && targetDay <= e;
    });
  }, [filteredEvents, selectedDayIso]);

  const shiftMonth = (delta) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const openCreateModal = (isoDate = selectedDayIso) => {
    setModalEvent({
      id: null,
      title: '',
      category: 'master',
      startDate: isoDate || todayIso,
      endDate: isoDate || todayIso,
      time: '21:00',
      memo: ''
    });
  };

  const handleSaveModal = (e) => {
    e.preventDefault();
    if (!modalEvent || !modalEvent.title.trim()) return;
    const normalized = {
      ...modalEvent,
      title: modalEvent.title.trim(),
      endDate:
        modalEvent.endDate && modalEvent.endDate >= modalEvent.startDate
          ? modalEvent.endDate
          : modalEvent.startDate
    };
    if (normalized.id) {
      setEvents((prev) => prev.map((ev) => (ev.id === normalized.id ? normalized : ev)));
    } else {
      setEvents((prev) => [
        ...prev,
        { ...normalized, id: `cal_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` }
      ]);
    }
    setSelectedDayIso(normalized.startDate);
    setModalEvent(null);
  };

  const handleDeleteEvent = (id) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
    setModalEvent(null);
  };

  const weekdays = lang === 'en' ? WEEKDAYS_EN : WEEKDAYS_KO;

  return (
    <div className="content-wrap calendar-wrap">
      <div className="cal-toolbar">
        <div className="cal-nav-group">
          <button type="button" className="btn cal-nav-btn" onClick={() => shiftMonth(-1)}>
            ‹
          </button>
          <span className="cal-month-title tabular">
            {viewYear}.{pad(viewMonth + 1)}
          </span>
          <button type="button" className="btn cal-nav-btn" onClick={() => shiftMonth(1)}>
            ›
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setViewYear(today.getFullYear());
              setViewMonth(today.getMonth());
              setSelectedDayIso(todayIso);
            }}
          >
            {lang === 'en' ? 'Today' : '오늘'}
          </button>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openCreateModal(selectedDayIso)}
        >
          {lang === 'en' ? '+ Add Operation' : '+ 작전 · 일정 추가'}
        </button>
      </div>

      <div className="cal-cat-strip">
        <button
          type="button"
          className={`cal-cat-pill${activeCat === 'all' ? ' active' : ''}`}
          onClick={() => setActiveCat('all')}
        >
          {lang === 'en' ? 'All' : '전체'}
        </button>
        {CALENDAR_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={`cal-cat-pill${activeCat === cat.id ? ' active' : ''}`}
            style={{ '--cat-c': cat.color }}
            onClick={() => setActiveCat(cat.id)}
          >
            <span className="cal-cat-dot" />
            <span>{lang === 'en' ? cat.labelEn : cat.labelKo}</span>
          </button>
        ))}
      </div>

      <div className="cal-board">
        <div className="cal-weekdays">
          {weekdays.map((wd, idx) => (
            <div
              key={wd}
              className={`cal-weekday${idx === 0 ? ' is-sun' : idx === 6 ? ' is-sat' : ''}`}
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="cal-weeks">
          {weeks.map((week) => (
            <div key={week.weekKey} className="cal-week-row">
              <div className="cal-week-bg">
                {week.days.map((d) => (
                  <button
                    key={d.iso}
                    type="button"
                    className={`cal-day-cell${d.inMonth ? '' : ' is-out'}${d.iso === todayIso ? ' is-today' : ''}${d.iso === selectedDayIso ? ' is-selected' : ''}`}
                    onClick={() => setSelectedDayIso(d.iso)}
                    onDoubleClick={() => openCreateModal(d.iso)}
                  >
                    <span
                      className={`cal-day-num tabular${d.dow === 0 ? ' is-sun' : d.dow === 6 ? ' is-sat' : ''}`}
                    >
                      {d.dayNum}
                    </span>
                  </button>
                ))}
              </div>

              <div className="cal-week-timelines">
                {week.lanes.slice(0, 4).map((lane, lIdx) => (
                  <div key={lIdx} className="cal-timeline-lane">
                    {lane.map((seg) => {
                      const meta = CAT_MAP[seg.ev.category] || CALENDAR_CATEGORIES[0];
                      return (
                        <button
                          key={`${seg.ev.id}_${week.weekKey}`}
                          type="button"
                          className={`cal-timeline-bar${seg.continuesLeft ? ' cont-left' : ''}${seg.continuesRight ? ' cont-right' : ''}`}
                          style={{
                            gridColumn: `${seg.colStart + 1} / span ${seg.span}`,
                            '--bar-c': meta.color
                          }}
                          title={`${seg.ev.title} (${seg.ev.startDate} ~ ${seg.ev.endDate}) ${seg.ev.time || ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDayIso(seg.ev.startDate);
                            setModalEvent({ ...seg.ev });
                          }}
                        >
                          <span className="cal-bar-time tabular">{seg.ev.time}</span>
                          <span className="cal-bar-title">{seg.ev.title}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Selected Day Clan/Alliance Operations Briefing */}
      <div className="cal-day-brief">
        <div className="cal-brief-head">
          <span className="cal-brief-date tabular">
            {selectedDayIso} {lang === 'en' ? 'Operations Plan' : '혈맹 · 연합 작전 일정'}
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => openCreateModal(selectedDayIso)}
          >
            {lang === 'en' ? '+ Add on this day' : '+ 이 날짜에 추가'}
          </button>
        </div>

        {selectedDayEvents.length === 0 ? (
          <div className="cal-brief-empty">
            {lang === 'en'
              ? 'No scheduled content or operations on this date. Double-click any day to add.'
              : '선택한 날짜에 등록된 컨텐츠·작전이 없습니다. 날짜를 더블클릭해 일정을 추가할 수 있습니다.'}
          </div>
        ) : (
          <div className="cal-brief-list">
            {selectedDayEvents.map((ev) => {
              const meta = CAT_MAP[ev.category] || CALENDAR_CATEGORIES[0];
              return (
                <div
                  key={ev.id}
                  className="cal-brief-card"
                  style={{ '--bar-c': meta.color }}
                  onClick={() => setModalEvent({ ...ev })}
                >
                  <div className="cal-brief-card-top">
                    <span className="cal-brief-cat">
                      {lang === 'en' ? meta.labelEn : meta.labelKo}
                    </span>
                    <span className="cal-brief-title">{ev.title}</span>
                    <span className="cal-brief-span tabular">
                      {ev.startDate === ev.endDate
                        ? ev.startDate
                        : `${ev.startDate} ~ ${ev.endDate}`}
                      {ev.time ? ` · ${ev.time}` : ''}
                    </span>
                  </div>
                  {ev.memo && <p className="cal-brief-memo">{ev.memo}</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Operation Event Modal */}
      {modalEvent && (
        <div
          className="modal-backdrop open"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalEvent(null);
          }}
        >
          <form
            className="modal-glass cal-event-modal"
            onSubmit={handleSaveModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <span className="modal-title">
                {modalEvent.id
                  ? lang === 'en'
                    ? 'Edit Operation'
                    : '작전 · 일정 수정'
                  : lang === 'en'
                    ? 'New Operation'
                    : '작전 · 일정 등록'}
              </span>
            </div>

            <div className="modal-form">
              <div className="modal-field">
                <span className="field-label">{lang === 'en' ? 'Category' : '컨텐츠 분류'}</span>
                <div className="cal-modal-cats">
                  {CALENDAR_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`cal-cat-pill${modalEvent.category === c.id ? ' active' : ''}`}
                      style={{ '--cat-c': c.color }}
                      onClick={() => setModalEvent((prev) => ({ ...prev, category: c.id }))}
                    >
                      <span className="cal-cat-dot" />
                      <span>{lang === 'en' ? c.labelEn : c.labelKo}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="modal-field">
                <span className="field-label">{lang === 'en' ? 'Title' : '일정 / 작전명'}</span>
                <input
                  className="modal-input"
                  type="text"
                  required
                  placeholder="예: 마스터 던전 고대의 섬 집결"
                  value={modalEvent.title}
                  onChange={(e) => setModalEvent((prev) => ({ ...prev, title: e.target.value }))}
                />
              </div>

              <div className="cal-modal-date-grid">
                <div className="modal-field">
                  <span className="field-label">{lang === 'en' ? 'Start Date' : '시작일'}</span>
                  <input
                    className="modal-input tabular"
                    type="date"
                    value={modalEvent.startDate}
                    onChange={(e) =>
                      setModalEvent((prev) => ({
                        ...prev,
                        startDate: e.target.value,
                        endDate: prev.endDate < e.target.value ? e.target.value : prev.endDate
                      }))
                    }
                  />
                </div>
                <div className="modal-field">
                  <span className="field-label">{lang === 'en' ? 'End Date' : '종료일'}</span>
                  <input
                    className="modal-input tabular"
                    type="date"
                    value={modalEvent.endDate}
                    min={modalEvent.startDate}
                    onChange={(e) =>
                      setModalEvent((prev) => ({ ...prev, endDate: e.target.value }))
                    }
                  />
                </div>
                <div className="modal-field">
                  <span className="field-label">{lang === 'en' ? 'Time' : '시간'}</span>
                  <input
                    className="modal-input tabular"
                    type="text"
                    placeholder="21:00"
                    value={modalEvent.time || ''}
                    onChange={(e) => setModalEvent((prev) => ({ ...prev, time: e.target.value }))}
                  />
                </div>
              </div>

              <div className="modal-field">
                <span className="field-label">
                  {lang === 'en' ? 'Clan / Alliance Strategy Memo' : '혈맹 · 연합 작전 메모'}
                </span>
                <input
                  className="modal-input"
                  type="text"
                  placeholder="집결 시간, 파티 편성, 통제 구간 등"
                  value={modalEvent.memo || ''}
                  onChange={(e) => setModalEvent((prev) => ({ ...prev, memo: e.target.value }))}
                />
              </div>
            </div>

            <div className="modal-actions">
              {modalEvent.id ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => handleDeleteEvent(modalEvent.id)}
                >
                  {lang === 'en' ? 'Delete' : '삭제'}
                </button>
              ) : (
                <span />
              )}
              <div className="modal-actions-right">
                <button type="button" className="btn" onClick={() => setModalEvent(null)}>
                  {lang === 'en' ? 'Cancel' : '취소'}
                </button>
                <button type="submit" className="btn btn-primary">
                  {lang === 'en' ? 'Save' : '저장'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
