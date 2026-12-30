import React, { useRef, useState } from 'react';
import { GRADE_META, findItemByName, getItemIconUrls } from '../data/catalog';
import ItemTooltipPortal from './ItemTooltipPortal';

export default function ItemArt({
  itemName,
  size = 54,
  disableTooltip = false,
  selectedServer = null
}) {
  const wrapRef = useRef(null);
  const [anchorRect, setAnchorRect] = useState(null);
  const [imgFailed, setImgFailed] = useState(false);

  const item = findItemByName(itemName);
  const { primary, fallback } = getItemIconUrls(item);
  const gm = item ? GRADE_META[item.g] || GRADE_META.common : null;

  const handleEnter = () => {
    if (disableTooltip || !item || !wrapRef.current) return;
    if (document.documentElement.dataset.theme === 'spreadsheet') return;
    setAnchorRect(wrapRef.current.getBoundingClientRect());
  };

  const handleLeave = () => {
    if (disableTooltip) return;
    setAnchorRect(null);
  };

  if (!item || !primary || imgFailed) {
    return (
      <div
        ref={wrapRef}
        className="item-art-box"
        style={{ width: size, height: size }}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
      >
        <svg width={size} height={size} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
          <rect
            x="14"
            y="14"
            width="36"
            height="36"
            rx="5"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeDasharray="3 3"
            fill="none"
          />
          <line x1="32" y1="24" x2="32" y2="40" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.5" />
          <line x1="24" y1="32" x2="40" y2="32" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.5" />
        </svg>
        {!disableTooltip && item && (
          <ItemTooltipPortal
            item={item}
            anchorRect={anchorRect}
            selectedServer={selectedServer}
          />
        )}
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="item-art-box has-real-img"
      style={{
        width: size,
        height: size,
        borderColor: gm ? gm.color : undefined
      }}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <img
        src={primary}
        alt={item.n}
        loading="lazy"
        className="item-real-img"
        onError={(e) => {
          if (fallback && e.currentTarget.src !== fallback) {
            e.currentTarget.src = fallback;
          } else {
            setImgFailed(true);
          }
        }}
      />
      {!disableTooltip && (
        <ItemTooltipPortal
          item={item}
          anchorRect={anchorRect}
          selectedServer={selectedServer}
        />
      )}
    </div>
  );
}
