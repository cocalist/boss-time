import React, { useEffect, useState } from 'react';
import { HoloPokemonCard, MiniCardCylinderTicker } from './GachaCardCore';

export default function GachaShowcaseModal({
  open,
  initialCard,
  originRect,
  allCards = [],
  lang = 'ko',
  selectedServer = null,
  onClose
}) {
  const [featured, setFeatured] = useState(null);
  const [carouselCards, setCarouselCards] = useState([]);
  const [flyAnim, setFlyAnim] = useState({ key: 0, dx: 0, dy: -220 });

  useEffect(() => {
    if (!open || !initialCard) {
      setFeatured(null);
      return;
    }

    const others = allCards.filter((c) => c.uid !== initialCard.uid);
    setFeatured(initialCard);
    setCarouselCards(others);

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.41;
    const ox = originRect ? originRect.left + originRect.width / 2 : cx + 180;
    const oy = originRect ? originRect.top + originRect.height / 2 : 30;

    setFlyAnim({
      key: Date.now(),
      dx: Math.round(ox - cx),
      dy: Math.round(oy - cy)
    });
  }, [open, initialCard, originRect, allCards]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Swap clicked 1/4 cylinder card into center with 360° 3D spin,
  // inserting the previously featured center card into the ticker array right at that slot!
  const handleSwapFromTicker = (clickedCard, rect, slotIndex) => {
    if (!clickedCard || !featured || clickedCard.uid === featured.uid) return;

    const prevFeatured = featured;
    setCarouselCards((prev) => {
      const idx = prev.findIndex((c) => c.uid === clickedCard.uid);
      const next = [...prev];
      if (idx >= 0) {
        next.splice(idx, 1, prevFeatured);
      } else {
        const insertAt = Math.min(next.length, Math.max(0, slotIndex ?? 0));
        next.splice(insertAt, 0, prevFeatured);
      }
      return next;
    });

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.41;
    const ox = rect ? rect.left + rect.width / 2 : cx;
    const oy = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.78;

    setFeatured(clickedCard);
    setFlyAnim({
      key: Date.now(),
      dx: Math.round(ox - cx),
      dy: Math.round(oy - cy)
    });
  };

  if (!open || !featured) return null;

  return (
    <div
      className="modal-backdrop showcase-backdrop open"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="showcase-stage" onClick={(e) => e.stopPropagation()}>
        <div
          key={flyAnim.key}
          className="showcase-center-fly"
          style={{
            '--fly-dx': `${flyAnim.dx}px`,
            '--fly-dy': `${flyAnim.dy}px`
          }}
        >
          <HoloPokemonCard
            card={featured}
            flipped
            selected
            lang={lang}
            selectedServer={selectedServer}
          />
        </div>

        {carouselCards.length > 0 && (
          <div className="showcase-cylinder-wrap">
            <MiniCardCylinderTicker
              cards={carouselCards}
              lang={lang}
              cylindrical
              onSelectCard={handleSwapFromTicker}
            />
          </div>
        )}
      </div>
    </div>
  );
}
