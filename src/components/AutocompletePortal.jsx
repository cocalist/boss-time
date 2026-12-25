import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function AutocompletePortal({
  open,
  anchorRect,
  items,
  selectedIdx,
  onSelect,
  onClose
}) {
  const portalRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleScroll = (e) => {
      if (portalRef.current && (e.target === portalRef.current || portalRef.current.contains(e.target))) {
        return;
      }
      onClose();
    };
    const handleResize = () => onClose();
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !portalRef.current) return;
    const activeEl = portalRef.current.querySelector('.ac-item.active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  }, [open, selectedIdx, items]);

  const style = anchorRect
    ? {
        left: `${anchorRect.left}px`,
        top: `${anchorRect.bottom + 4}px`,
        width: `${Math.max(anchorRect.width, 190)}px`
      }
    : undefined;

  return createPortal(
    <div
      ref={portalRef}
      className={`ac-portal${open && items.length > 0 ? ' open' : ''}`}
      style={style}
      onMouseDown={(e) => e.preventDefault()}
      onWheel={(e) => e.stopPropagation()}
    >
      {items.map((entry, idx) => (
        <div
          key={`${entry.label}_${idx}`}
          className={`ac-item${idx === selectedIdx ? ' active' : ''}`}
          onMouseDown={(e) => {
            e.preventDefault();
            onSelect(entry.label);
          }}
        >
          <span>{entry.label}</span>
          {entry.color && <span className="grade-dot" style={{ background: entry.color }} />}
        </div>
      ))}
    </div>,
    document.body
  );
}
