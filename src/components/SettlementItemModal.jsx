import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GRADE_META, getItemIconUrls, searchItems } from '../data/catalog';
import AutocompletePortal from './AutocompletePortal';
import ItemArt from './ItemArt';

export default function SettlementItemModal({
  item,
  recentCutBosses = [],
  onConfirm,
  onDelete,
  onClose
}) {
  const [bossName, setBossName] = useState('');
  const [itemName, setItemName] = useState('');
  const [activeAc, setActiveAc] = useState(null); // 'boss' | 'item' | null
  const [acIdx, setAcIdx] = useState(0);
  const [anchorRect, setAnchorRect] = useState(null);

  const bossInputRef = useRef(null);
  const itemInputRef = useRef(null);

  useEffect(() => {
    if (!item) {
      setActiveAc(null);
      return;
    }
    setBossName(item.bossName || '');
    setItemName(item.itemName || '');
    setAcIdx(0);
    setActiveAc(null);
    requestAnimationFrame(() => {
      itemInputRef.current?.focus();
    });
  }, [item]);

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (activeAc) setActiveAc(null);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [item, activeAc, onClose]);

  const candidates = useMemo(() => {
    if (!activeAc) return [];
    if (activeAc === 'boss') {
      const q = (bossName || '').trim().toLowerCase();
      return recentCutBosses
        .filter((b) => !q || b.name.toLowerCase().includes(q))
        .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
        .slice(0, 24)
        .map((b) => ({
          label: b.name,
          color: (GRADE_META[b.grade] || GRADE_META.heroic).color
        }));
    }
    const q = (itemName || '').trim().toLowerCase();
    if (!q) return [];
    return searchItems(q, 24).map((it) => {
      const urls = getItemIconUrls(it);
      return {
        label: it.n,
        color: (GRADE_META[it.g] || GRADE_META.common).color,
        iconUrl: urls.primary,
        fallbackIconUrl: urls.fallback
      };
    });
  }, [activeAc, bossName, itemName, recentCutBosses]);

  const closeAc = useCallback(() => setActiveAc(null), []);

  const openAc = (field) => {
    const ref = field === 'boss' ? bossInputRef : itemInputRef;
    if (ref.current) setAnchorRect(ref.current.getBoundingClientRect());
    setAcIdx(0);
    setActiveAc(field);
  };

  const applyCandidate = (field, label) => {
    if (field === 'boss') setBossName(label);
    else setItemName(label);
    setActiveAc(null);
  };

  const handleSave = () => {
    if (!item) return;
    onConfirm(item.id, {
      bossName: bossName.trim(),
      itemName: itemName.trim()
    });
  };

  const handleFieldKeyDown = (field) => (e) => {
    const hasList = activeAc === field && candidates.length > 0;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (activeAc !== field) openAc(field);
      else setAcIdx((p) => (p + 1) % candidates.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (activeAc !== field) openAc(field);
      else setAcIdx((p) => (p - 1 + candidates.length) % candidates.length);
    } else if (e.key === 'Tab' && hasList) {
      e.preventDefault();
      const chosen = candidates[acIdx] || candidates[0];
      if (chosen) applyCandidate(field, chosen.label);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hasList) {
        const chosen = candidates[acIdx] || candidates[0];
        if (chosen) {
          applyCandidate(field, chosen.label);
          return;
        }
      }
      handleSave();
    }
  };

  return (
    <>
      <div
        className={`modal-backdrop${item ? ' open' : ''}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="modal-glass" role="dialog" aria-modal="true" aria-label="정산 아이템 수정">
          <div className="modal-header">
            <span className="modal-title">정산 내역 수정</span>
          </div>

          <div className="modal-form">
            <div className="modal-field">
              <label className="field-label" htmlFor="mSettleBossName">
                보스 이름
              </label>
              <input
                ref={bossInputRef}
                id="mSettleBossName"
                className="modal-input"
                type="text"
                value={bossName}
                autoComplete="off"
                placeholder="보스 이름 검색"
                onFocus={() => openAc('boss')}
                onChange={(e) => {
                  setBossName(e.target.value);
                  openAc('boss');
                }}
                onKeyDown={handleFieldKeyDown('boss')}
                onBlur={() => {
                  setTimeout(() => {
                    setActiveAc((prev) => (prev === 'boss' ? null : prev));
                  }, 130);
                }}
              />
            </div>

            <div className="settle-edit-row">
              <div className="item-thumb-settle">
                <ItemArt itemName={itemName} size={52} disableTooltip />
              </div>

              <div className="modal-field" style={{ flex: 1 }}>
                <label className="field-label" htmlFor="mSettleItemName">
                  아이템 이름
                </label>
                <input
                  ref={itemInputRef}
                  id="mSettleItemName"
                  className="modal-input"
                  type="text"
                  value={itemName}
                  autoComplete="off"
                  placeholder="아이템 이름 검색"
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setItemName(nextVal);
                    if (nextVal.trim()) openAc('item');
                    else setActiveAc(null);
                  }}
                  onKeyDown={handleFieldKeyDown('item')}
                  onBlur={() => {
                    setTimeout(() => {
                      setActiveAc((prev) => (prev === 'item' ? null : prev));
                    }, 130);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="modal-actions">
            <button
              className="btn btn-danger"
              type="button"
              onClick={() => item && onDelete(item.id)}
            >
              삭제
            </button>
            <div className="modal-actions-right">
              <button className="btn" type="button" style={{ height: '32px' }} onClick={onClose}>
                취소
              </button>
              <button className="btn btn-primary" type="button" onClick={handleSave}>
                수정
              </button>
            </div>
          </div>
        </div>
      </div>

      <AutocompletePortal
        open={Boolean(item) && Boolean(activeAc)}
        anchorRect={anchorRect}
        items={candidates}
        selectedIdx={acIdx}
        onSelect={(label) => {
          if (activeAc) applyCandidate(activeAc, label);
        }}
        onClose={closeAc}
      />
    </>
  );
}
