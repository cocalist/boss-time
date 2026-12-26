import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import slashSheetSrc from '../assets/slash/cut-slash-sheet.png';

const COLS = 5;
const FW = 256;
const FH = 144;
const START_FRAME = 1; // Skip empty frame 0 for instant response
const TOTAL_FRAMES = 30;
const PLAY_FRAMES = TOTAL_FRAMES - START_FRAME; // 29 frames
const FRAME_MS = 24; // 2x faster (~0.70s total)
const TOTAL_DURATION = PLAY_FRAMES * FRAME_MS;
const FADE_START_RATIO = 0.72; // Smooth fade-out over final ~195ms

let preloadedSheet = null;
function getSheetImage() {
  if (!preloadedSheet && typeof Image !== 'undefined') {
    preloadedSheet = new Image();
    preloadedSheet.src = slashSheetSrc;
  }
  return preloadedSheet;
}

// Preload sprite sheet immediately on module import
getSheetImage();

export default function SlashFxPortal({ fx, onDone }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!fx) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const sheet = getSheetImage();

    let rafId = null;
    const startTime = performance.now();

    const render = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / TOTAL_DURATION);

      ctx.clearRect(0, 0, FW, FH);

      if (sheet && sheet.complete && sheet.naturalWidth > 0) {
        const frameOffset = Math.min(PLAY_FRAMES - 1, Math.floor(elapsed / FRAME_MS));
        const frameIdx = START_FRAME + frameOffset;
        const sx = (frameIdx % COLS) * FW;
        const sy = Math.floor(frameIdx / COLS) * FH;

        let alpha = 1;
        if (progress > FADE_START_RATIO) {
          const t = (progress - FADE_START_RATIO) / (1 - FADE_START_RATIO);
          alpha = Math.max(0, 1 - t * t);
        }

        ctx.globalAlpha = alpha;
        ctx.drawImage(sheet, sx, sy, FW, FH, 0, 0, FW, FH);
        ctx.globalAlpha = 1;
      }

      if (elapsed < TOTAL_DURATION) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, FW, FH);
        onDone?.(fx.id);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [fx, onDone]);

  if (!fx) return null;

  return createPortal(
    <canvas
      ref={canvasRef}
      width={FW}
      height={FH}
      className="slash-portal-canvas"
      style={{
        left: `${fx.x}px`,
        top: `${fx.y}px`
      }}
      aria-hidden="true"
    />,
    document.body
  );
}
