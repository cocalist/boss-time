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
        width: `${Math.max(anchorRect.width, 220)}px`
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
          <span className="ac-item-left">
            {entry.iconUrl ? (
              <>
                <img
                  className="ac-mini-icon"
                  src={entry.iconUrl}
                  alt=""
                  loading="lazy"
                  style={entry.color ? { borderColor: entry.color } : undefined}
                  onError={(e) => {
                    if (entry.fallbackIconUrl && e.currentTarget.src !== entry.fallbackIconUrl) {
                      e.currentTarget.src = entry.fallbackIconUrl;
                    } else {
                      e.currentTarget.style.display = 'none';
                    }
                  }}
                />
                {entry.color && (
                  <span
                    className="grade-dot ac-spreadsheet-dot"
                    style={{ background: entry.color }}
                  />
                )}
              </>
            ) : (
              entry.color && <span className="grade-dot" style={{ background: entry.color }} />
            )}
            <span className="ac-item-label">{entry.label}</span>
          </span>
        </div>
      ))}
    </div>,
    document.body
  );
}
