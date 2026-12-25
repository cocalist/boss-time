import React, { useId } from 'react';
import { GRADE_META, ITEM_CATALOG } from '../data/catalog';

export default function ItemArt({ itemName, size = 54 }) {
  const gradId = useId();
  const found = ITEM_CATALOG.find((i) => i.name === itemName);

  if (!itemName || !itemName.trim()) {
    return (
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
    );
  }

  const grade = found ? found.grade : 'heroic';
  const kind = found ? found.kind : 'material';
  const gm = GRADE_META[grade] || GRADE_META.heroic;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id={gradId} cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor={gm.color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={gm.bg} stopOpacity="0.98" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${gradId})`} />
      <rect x="2" y="2" width="60" height="60" rx="4" fill="none" stroke={gm.color} strokeOpacity="0.6" strokeWidth="1.5" />

      {kind === 'weapon' && (
        <>
          <path d="M44 16 L48 20 L28 40 L24 36 Z" fill={gm.color} fillOpacity="0.88" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1" />
          <path d="M21 34 L30 43" stroke={gm.color} strokeWidth="3" strokeLinecap="round" />
          <path d="M24 40 L17 47" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
        </>
      )}

      {kind === 'accessory' && (
        <>
          <circle cx="32" cy="35" r="12" fill="none" stroke={gm.color} strokeWidth="3.6" />
          <polygon points="32,14 38,22 32,28 26,22" fill={gm.color} stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1" />
        </>
      )}

      {kind === 'armor' && (
        <path
          d="M20 19 L27 16 L32 19 L37 16 L44 19 L47 28 L42 30 L40 46 L32 49 L24 46 L22 30 L17 28 Z"
          fill={gm.color}
          fillOpacity="0.32"
          stroke={gm.color}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}

      {kind === 'book' && (
        <>
          <rect x="19" y="15" width="26" height="34" rx="3" fill={gm.color} fillOpacity="0.28" stroke={gm.color} strokeWidth="2" />
          <line x1="25" y1="15" x2="25" y2="49" stroke={gm.color} strokeWidth="1.6" />
          <polygon points="35,25 39,32 35,39 31,32" fill={gm.color} />
        </>
      )}

      {kind !== 'weapon' && kind !== 'accessory' && kind !== 'armor' && kind !== 'book' && (
        <>
          <polygon
            points="32,14 46,24 42,45 22,45 18,24"
            fill={gm.color}
            fillOpacity="0.3"
            stroke={gm.color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="31" r="6" fill={gm.color} />
        </>
      )}
    </svg>
  );
}
