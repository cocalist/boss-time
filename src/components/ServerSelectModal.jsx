import React, { useEffect, useRef, useState } from 'react';
import { LINEAGE_WORLD_GROUPS, SERVER_EMBLEMS } from '../data/catalog';
import { useT } from '../i18n/translations';

export function ServerEmblemIcon({ emblem, size = 15 }) {
  switch (emblem) {
    case 'house':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="16" y="4.5" width="3" height="5" rx="0.6" fill="#94A3B8" stroke="#475569" strokeWidth="1" />
          <path d="M4.5 10.5V20.5H19.5V10.5L12 4.5L4.5 10.5Z" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M2.5 11.2L12 3.2L21.5 11.2" fill="#EF4444" stroke="#B91C1C" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="10" y="14" width="4" height="6.5" rx="0.8" fill="#92400E" />
          <rect x="6.5" y="12.5" width="2.4" height="2.4" rx="0.4" fill="#38BDF8" stroke="#0284C7" strokeWidth="0.7" />
          <rect x="15.1" y="12.5" width="2.4" height="2.4" rx="0.4" fill="#38BDF8" stroke="#0284C7" strokeWidth="0.7" />
        </svg>
      );
    case 'sword':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M19.8 3.2L14.2 5L6.8 12.4L11.6 17.2L19 9.8L20.8 4.2L19.8 3.2Z" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M19.6 4.4L9.4 14.6" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M5.2 11.4L12.6 18.8" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M7.6 16.4L4.4 19.6" stroke="#B91C1C" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="3.8" cy="20.2" r="1.7" fill="#FACC15" stroke="#B45309" strokeWidth="0.9" />
        </svg>
      );
    case 'pirate':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 10.5C5 6 8.2 3.5 12 3.5C15.8 3.5 19 6 20.5 10.5C17.2 9.4 14.5 9 12 9C9.5 9 6.8 9.4 3.5 10.5Z" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M5.2 10.2C7.4 9.5 16.6 9.5 18.8 10.2L18 11.9C15.5 11.3 8.5 11.3 6 11.9L5.2 10.2Z" fill="#DC2626" />
          <circle cx="12" cy="14.6" r="4.6" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.1" />
          <circle cx="10.3" cy="14.1" r="1.05" fill="#0F172A" />
          <circle cx="13.7" cy="14.1" r="1.05" fill="#0F172A" />
          <path d="M10.2 18.2V20.2H13.8V18.2" fill="#F8FAFC" stroke="#64748B" strokeWidth="1" />
          <path d="M5 20.5L19 16.5M19 20.5L5 16.5" stroke="#E2E8F0" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'castle':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 20.5V9.5H20V20.5H4Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M3.5 9.5V5.5H6.5V7.5H9V5.5H11.5V9.5H3.5Z" fill="#94A3B8" stroke="#475569" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M12.5 9.5V5.5H15V7.5H17.5V5.5H20.5V9.5H12.5Z" fill="#94A3B8" stroke="#475569" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M12 5.5V2.2L15.6 3.5L12 4.8" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="0.9" strokeLinejoin="round" />
          <path d="M9.5 20.5V15.3C9.5 13.9 10.6 12.8 12 12.8C13.4 12.8 14.5 13.9 14.5 15.3V20.5H9.5Z" fill="#78350F" stroke="#451A03" strokeWidth="1.1" />
        </svg>
      );
    case 'rice':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M11.5 21.5C11.2 15.8 12.4 10.2 15.8 4.2" stroke="#16A34A" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M11.5 17.5C8.2 16.5 6.4 14.4 5.5 12.2C8.4 12.4 10.6 14.3 11.5 17.5Z" fill="#22C55E" stroke="#15803D" strokeWidth="0.9" />
          <ellipse cx="14.5" cy="6.2" rx="2.3" ry="1.2" transform="rotate(-35 14.5 6.2)" fill="#FACC15" stroke="#B45309" strokeWidth="0.8" />
          <ellipse cx="11.2" cy="8.2" rx="2.3" ry="1.2" transform="rotate(24 11.2 8.2)" fill="#FDE047" stroke="#B45309" strokeWidth="0.8" />
          <ellipse cx="15.8" cy="9.6" rx="2.3" ry="1.2" transform="rotate(-24 15.8 9.6)" fill="#FACC15" stroke="#B45309" strokeWidth="0.8" />
          <ellipse cx="10.4" cy="11.8" rx="2.3" ry="1.2" transform="rotate(28 10.4 11.8)" fill="#FDE047" stroke="#B45309" strokeWidth="0.8" />
          <ellipse cx="15.2" cy="13.2" rx="2.3" ry="1.2" transform="rotate(-20 15.2 13.2)" fill="#FACC15" stroke="#B45309" strokeWidth="0.8" />
        </svg>
      );
    default:
      return null;
  }
}

export default function ServerSelectModal({
  open,
  lang = 'ko',
  primaryServer,
  extraServers = [],
  activeServerId,
  favoriteServerId = 'primary',
  serverTickets = 0,
  onSelectPrimary,
  onUpdatePrimaryEmblem,
  onSelectExtra,
  onAddExtraServer,
  onUpdateExtraEmblem,
  onSetFavoriteServer,
  onToggleExposeServer,
  onClose
}) {
  const t = useT(lang);
  const [world, setWorld] = useState(primaryServer?.world || '바츠');
  const [num, setNum] = useState(primaryServer?.num || 1);
  const [emblem, setEmblem] = useState(primaryServer?.emblem || 'house');
  const [holdTarget, setHoldTarget] = useState(null); // { key, pct }
  const holdRafRef = useRef(null);
  const holdStartRef = useRef(0);
  const holdCompletedRef = useRef(false);

  const cancelHold = () => {
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setHoldTarget(null);
  };

  useEffect(() => () => cancelHold(), []);

  useEffect(() => {
    if (!open) {
      cancelHold();
      return;
    }
    const curSrv =
      activeServerId !== 'primary'
        ? extraServers.find((x) => x.id === activeServerId) || primaryServer
        : primaryServer;
    setWorld(curSrv?.world || '바츠');
    setNum(curSrv?.num || 1);
    setEmblem(curSrv?.emblem || 'house');
  }, [open, primaryServer, extraServers, activeServerId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const onUp = () => {
      if (!holdCompletedRef.current) cancelHold();
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
    };
  }, [open, onClose]);

  const findOwned = (w, n) => {
    if (primaryServer?.world === w && primaryServer?.num === n) {
      return { kind: 'primary', id: 'primary', server: primaryServer };
    }
    const extra = extraServers.find((x) => x.world === w && x.num === n);
    if (extra) return { kind: 'extra', id: extra.id, server: extra };
    return null;
  };

  const handlePickServerNum = (targetWorld, targetNum) => {
    setWorld(targetWorld);
    setNum(targetNum);
    const owned = findOwned(targetWorld, targetNum);
    if (owned) {
      setEmblem(owned.server.emblem || 'house');
      if (owned.kind === 'primary') {
        if (owned.server.exposed === false) {
          onToggleExposeServer?.('primary', true);
        }
        onSelectPrimary?.({
          ...primaryServer,
          world: targetWorld,
          num: targetNum,
          exposed: true,
          label: `${targetWorld} ${targetNum}`
        });
      } else {
        if (owned.server.exposed === false) {
          onToggleExposeServer?.(owned.server.id, true);
        }
        onSelectExtra?.(owned.server.id);
      }
    }
  };

  const handleDoubleClickServer = (targetWorld, targetNum) => {
    cancelHold();
    const owned = findOwned(targetWorld, targetNum);
    if (!owned) return;
    if (owned.server.exposed === false) {
      onToggleExposeServer?.(owned.id, true);
    }
    onSetFavoriteServer?.(owned.id);
  };

  // Hold any unpurchased server button for 3 seconds to purchase/add using a Server Ticket
  const startServerHold = (e, targetWorld, targetNum) => {
    if (e.type === 'mousedown' && e.button !== 0) return;
    const owned = findOwned(targetWorld, targetNum);
    if (owned) return; // Already owned — normal click switches/exposes it, double-click favorites it

    setWorld(targetWorld);
    setNum(targetNum);
    cancelHold();
    holdCompletedRef.current = false;
    holdStartRef.current = performance.now();
    const key = `${targetWorld}_${targetNum}`;
    const durationMs = 3000;

    const step = (ts) => {
      const elapsed = ts - holdStartRef.current;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setHoldTarget({ key, pct });
      if (elapsed >= durationMs) {
        holdCompletedRef.current = true;
        holdRafRef.current = null;
        setHoldTarget(null);
        onAddExtraServer?.({
          world: targetWorld,
          num: targetNum,
          emblem
        });
        return;
      }
      holdRafRef.current = requestAnimationFrame(step);
    };

    holdRafRef.current = requestAnimationFrame(step);
  };

  const handlePickEmblem = (nextEmblem) => {
    setEmblem(nextEmblem);
    const owned = findOwned(world, num);
    if (owned?.kind === 'primary') {
      onUpdatePrimaryEmblem?.(nextEmblem);
    } else if (owned?.kind === 'extra') {
      onUpdateExtraEmblem?.(owned.server.id, nextEmblem);
    }
  };

  // Exposure strip shows ALL servers currently exposed in the Schedule menu (including primary 바츠 1)
  const exposedServersList = [
    ...(primaryServer && primaryServer.exposed !== false
      ? [{ ...primaryServer, id: 'primary', isPrimary: true }]
      : []),
    ...extraServers.filter((s) => s.exposed !== false)
  ];

  return (
    <div
      className={`modal-backdrop${open ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-glass server-modal-glass" role="dialog" aria-modal="true">
        <div className="modal-header server-modal-header">
          <div className="server-modal-title-group">
            <span className="modal-title">{t.serverSelectTitle}</span>
            <span className="server-ticket-gold-badge tabular">
              {lang === 'en' ? `Tickets ${serverTickets}` : `추가권 ${serverTickets}개`}
            </span>
          </div>
        </div>

        <div className="modal-form server-modal-form">
          {/* 3 Layered World Groups: 오리진 / 리저브 / 신규서버 (all visible at once, zero scrollbar) */}
          <div className="server-layers-stack">
            {LINEAGE_WORLD_GROUPS.map((grp) => (
              <div key={grp.id} className={`server-layer-box layer-${grp.id}`}>
                <div className="server-layer-label">
                  {lang === 'en' ? grp.labelEn : grp.labelKo}
                </div>
                <div className="server-matrix-list">
                  {grp.worlds.map((w) => {
                    const isRowWorld = world === w;
                    return (
                      <div
                        key={w}
                        className={`server-matrix-row${isRowWorld ? ' is-selected-world' : ''}`}
                      >
                        <button
                          type="button"
                          className={`server-matrix-world${isRowWorld ? ' active' : ''}`}
                          onClick={() => handlePickServerNum(w, num)}
                        >
                          {w}
                        </button>
                        <div className="server-matrix-nums">
                          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((n) => {
                            const owned = findOwned(w, n);
                            const isPicked = world === w && num === n;
                            const isPurchased = Boolean(owned);
                            const isHiddenOwned = Boolean(owned && owned.server.exposed === false);
                            const isFav = Boolean(owned && favoriteServerId === owned.id);
                            const shownEmblem = owned
                              ? owned.server.emblem || 'house'
                              : isPicked
                                ? emblem
                                : null;
                            const cellKey = `${w}_${n}`;
                            const holdPct = holdTarget?.key === cellKey ? holdTarget.pct : 0;
                            return (
                              <button
                                key={n}
                                type="button"
                                className={`server-matrix-btn tabular${isPicked ? ' picked' : ''}${isPurchased ? ' is-purchased active' : ''}${isHiddenOwned ? ' is-hidden-owned' : ''}${isFav ? ' is-favorite' : ''}${holdPct > 0 ? ' is-holding' : ''}`}
                                title={
                                  isPurchased
                                    ? isFav
                                      ? `${w} ${n} · 즐겨찾기 (첫화면 기본 서버)`
                                      : `${w} ${n} · 클릭: 노출/선택 · 더블클릭: 첫화면 즐겨찾기`
                                    : `${w} ${n} · 3초간 길게 누르면 서버 추가권으로 구매(추가)`
                                }
                                onMouseDown={(e) => startServerHold(e, w, n)}
                                onTouchStart={(e) => startServerHold(e, w, n)}
                                onMouseLeave={() => {
                                  if (holdTarget?.key === cellKey) cancelHold();
                                }}
                                onClick={() => handlePickServerNum(w, n)}
                                onDoubleClick={(e) => {
                                  e.preventDefault();
                                  handleDoubleClickServer(w, n);
                                }}
                              >
                                {holdPct > 0 && (
                                  <span
                                    className="server-hold-fill"
                                    style={{ width: `${holdPct.toFixed(1)}%` }}
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="server-matrix-btn-inner">
                                  {isFav && (
                                    <svg
                                      className="fav-star-mini"
                                      width="9"
                                      height="9"
                                      viewBox="0 0 24 24"
                                      fill="#FACC15"
                                      stroke="#CA8A04"
                                      strokeWidth="1.6"
                                      aria-hidden="true"
                                    >
                                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                    </svg>
                                  )}
                                  {shownEmblem && (
                                    <span className="server-num-emblem">
                                      <ServerEmblemIcon emblem={shownEmblem} size={11} />
                                    </span>
                                  )}
                                  <span>{n}</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="server-addon-box">
            <div className="server-status-bar">
              <div className="server-emblem-row">
                <div className="server-status-head">
                  <span className="field-label">{t.serverStatusSection}</span>
                  <span className="server-hold-tip">
                    {lang === 'en'
                      ? 'Hold server # 3s to add · Dbl-click owned to favorite'
                      : '미보유 서버 3초 길게 눌러 추가 · 보유 서버 더블클릭 시 즐겨찾기'}
                  </span>
                </div>
                <div className="server-emblem-group">
                  {SERVER_EMBLEMS.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      className={`server-emblem-btn${emblem === em.id ? ' active' : ''}`}
                      title={lang === 'en' ? em.labelEn : em.labelKo}
                      onClick={() => handlePickEmblem(em.id)}
                    >
                      <ServerEmblemIcon emblem={em.id} size={15} />
                      <span>{lang === 'en' ? em.labelEn : em.labelKo}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {exposedServersList.length > 0 && (
              <div className="server-extra-list">
                {exposedServersList.map((srv) => {
                  const isFav = favoriteServerId === srv.id;
                  const canHide = exposedServersList.length > 1;
                  return (
                    <div
                      key={srv.id}
                      className={`server-extra-chip${activeServerId === srv.id ? ' active' : ''}${isFav ? ' is-favorite' : ''}`}
                    >
                      <button
                        type="button"
                        className="server-extra-select"
                        title={
                          isFav
                            ? `${srv.world} ${srv.num} · 즐겨찾기 (첫화면 기본 서버)`
                            : `${srv.world} ${srv.num} · 클릭: 이동 · 더블클릭: 첫화면 즐겨찾기`
                        }
                        onClick={() => {
                          if (srv.isPrimary) {
                            onSelectPrimary?.(primaryServer);
                          } else {
                            onSelectExtra?.(srv.id);
                          }
                        }}
                        onDoubleClick={(e) => {
                          e.preventDefault();
                          onSetFavoriteServer?.(srv.id);
                        }}
                      >
                        {isFav && (
                          <svg
                            className="fav-star-icon"
                            width="11"
                            height="11"
                            viewBox="0 0 24 24"
                            fill="#FACC15"
                            stroke="#CA8A04"
                            strokeWidth="1.6"
                            aria-hidden="true"
                          >
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                          </svg>
                        )}
                        <ServerEmblemIcon emblem={srv.emblem || 'house'} size={13} />
                        <span>
                          {srv.world} {srv.num}
                        </span>
                      </button>
                      {canHide && (
                        <button
                          type="button"
                          className="server-extra-del"
                          title={
                            lang === 'en'
                              ? 'Hide from schedule bar (DB kept)'
                              : '스케줄 노출에서 숨기기 (스케줄 DB는 유지됨)'
                          }
                          aria-label={t.delete}
                          onClick={() => onToggleExposeServer?.(srv.id, false)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="modal-actions">
          <span />
          <div className="modal-actions-right">
            <button className="btn btn-primary" type="button" onClick={onClose}>
              {t.confirm}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
