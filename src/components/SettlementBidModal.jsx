import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatNumber } from '../utils/time';

export default function SettlementBidModal({
  target, // { item, bid, anchorRect } | null
  currentUser,
  onConfirm,
  onDeleteBid,
  onClose
}) {
  const [bidderName, setBidderName] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [pos, setPos] = useState(null);
  const dialogRef = useRef(null);
  const nameRef = useRef(null);
  const priceRef = useRef(null);

  const isEdit = Boolean(target?.bid);
  const canEdit = !isEdit || (target?.bid?.ownerId && target.bid.ownerId === currentUser?.id);

  useEffect(() => {
    if (!target?.item) {
      setPos(null);
      return;
    }
    if (target.bid) {
      setBidderName(target.bid.bidderName || '');
      setPriceStr(target.bid.price ? String(target.bid.price) : '');
      requestAnimationFrame(() => priceRef.current?.focus());
    } else {
      setBidderName(currentUser?.name || '');
      setPriceStr('');
      requestAnimationFrame(() => {
        if (currentUser?.name) priceRef.current?.focus();
        else nameRef.current?.focus();
      });
    }
  }, [target, currentUser]);

  // Position popup directly below or above the target settlement card
  useLayoutEffect(() => {
    if (!target?.item || !dialogRef.current) return;
    const rect = target.anchorRect;
    const dialogRect = dialogRef.current.getBoundingClientRect();
    const popW = dialogRect.width || 360;
    const popH = dialogRect.height || 240;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;

    if (!rect) {
      setPos({
        left: Math.max(margin, (vw - popW) / 2),
        top: Math.max(margin, (vh - popH) / 2)
      });
      return;
    }

    let left = rect.left + (rect.width - popW) / 2;
    if (left + popW > vw - margin) left = vw - popW - margin;
    if (left < margin) left = margin;

    let top = rect.bottom + gap;
    if (top + popH > vh - margin) {
      const aboveTop = rect.top - popH - gap;
      top = aboveTop >= margin ? aboveTop : Math.max(margin, vh - popH - margin);
    }

    setPos({ left, top });
  }, [target]);

  useEffect(() => {
    if (!target?.item) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  const parsedPrice = Number(String(priceStr).replace(/[^\d]/g, ''));
  const canSubmit = Boolean(canEdit && bidderName.trim() && parsedPrice > 0);

  const handleSubmit = () => {
    if (!target?.item || !canSubmit) return;
    onConfirm(target.item.id, {
      bidId: target.bid?.id || null,
      bidderName: bidderName.trim(),
      price: parsedPrice
    });
  };

  return (
    <div
      className={`modal-backdrop bid-modal-backdrop${target?.item ? ' open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal-glass bid-modal-popover"
        style={pos ? { left: `${pos.left}px`, top: `${pos.top}px` } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label="아이템 입찰"
      >
        <div className="modal-header">
          <span className="modal-title">{isEdit ? '입찰가 수정' : '아이템 입찰'}</span>
          {target?.item?.itemName && (
            <span className="bid-modal-item-sub">{target.item.itemName}</span>
          )}
        </div>

        <div className="modal-form">
          <div className="modal-field">
            <label className="field-label" htmlFor="mBidUserName">
              입찰자 이름
            </label>
            <input
              ref={nameRef}
              id="mBidUserName"
              className="modal-input"
              type="text"
              value={bidderName}
              disabled={isEdit}
              autoComplete="off"
              placeholder="캐릭터명 입력"
              onChange={(e) => setBidderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  priceRef.current?.focus();
                }
              }}
            />
          </div>

          <div className="modal-field">
            <label className="field-label" htmlFor="mBidPrice">
              입찰 가격 (다이아)
            </label>
            <input
              ref={priceRef}
              id="mBidPrice"
              className="modal-input tabular"
              type="text"
              inputMode="numeric"
              value={priceStr ? formatNumber(priceStr) : ''}
              disabled={!canEdit}
              autoComplete="off"
              placeholder="입찰 다이아 입력"
              onChange={(e) => setPriceStr(e.target.value.replace(/[^\d]/g, ''))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />
          </div>
        </div>

        <div className="modal-actions">
          {isEdit && canEdit ? (
            <button
              className="btn btn-danger"
              type="button"
              onClick={() => onDeleteBid?.(target.item.id, target.bid.id)}
            >
              삭제
            </button>
          ) : (
            <span />
          )}
          <div className="modal-actions-right">
            <button className="btn" type="button" style={{ height: '32px' }} onClick={onClose}>
              취소
            </button>
            <button
              className="btn btn-primary"
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
            >
              {isEdit ? '수정' : '입찰'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
