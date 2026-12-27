import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

function DustEffectInstance({ effect, onDone }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !effect) return undefined;

    const { rect, isLight } = effect;
    const padLeft = 24;
    const padBottom = 24;
    const padRight = 150;
    const padTop = 120;

    const cssW = Math.ceil(rect.width + padLeft + padRight);
    const cssH = Math.ceil(rect.height + padTop + padBottom);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.scale(dpr, dpr);

    const originX = padLeft;
    const originY = padTop;
    const cardW = rect.width;
    const cardH = rect.height;

    const dustPalette = isLight
      ? ['rgba(100,116,139,', 'rgba(148,163,184,', 'rgba(59,130,246,', 'rgba(71,85,105,']
      : ['rgba(203,213,225,', 'rgba(148,163,184,', 'rgba(129,140,248,', 'rgba(226,232,240,'];

    const smokeColor = isLight ? 'rgba(148,163,184,' : 'rgba(148,163,195,';

    // Generate fine dust motes distributed across card shape
    const dustCount = Math.min(110, Math.max(64, Math.round(cardW / 8)));
    const dustParticles = Array.from({ length: dustCount }, () => {
      const rx = Math.random();
      const ry = Math.random();
      // Right-top edge disintegrates slightly earlier, sweeping across to bottom-left
      const delay = (1 - rx) * 0.22 + ry * 0.08 + Math.random() * 0.1;
      return {
        x: originX + rx * cardW,
        y: originY + ry * cardH,
        vx: 75 + Math.random() * 145,
        vy: -(42 + Math.random() * 105),
        size: 1.4 + Math.random() * 2.8,
        alpha: 0.55 + Math.random() * 0.4,
        color: dustPalette[Math.floor(Math.random() * dustPalette.length)],
        delay,
        life: 0.46 + Math.random() * 0.34,
        wobbleFreq: 5 + Math.random() * 6,
        wobbleAmp: 6 + Math.random() * 12,
        phase: Math.random() * Math.PI * 2
      };
    });

    // Generate soft curling smoke puffs drifting up-right
    const smokeCount = 28;
    const smokePuffs = Array.from({ length: smokeCount }, () => {
      const rx = Math.random();
      const ry = Math.random();
      const delay = (1 - rx) * 0.18 + Math.random() * 0.12;
      return {
        x: originX + rx * cardW,
        y: originY + ry * cardH,
        vx: 48 + Math.random() * 92,
        vy: -(34 + Math.random() * 76),
        r0: 10 + Math.random() * 12,
        rGrow: 18 + Math.random() * 24,
        alpha: isLight ? 0.18 + Math.random() * 0.12 : 0.22 + Math.random() * 0.16,
        delay,
        life: 0.54 + Math.random() * 0.34,
        driftPhase: Math.random() * Math.PI * 2
      };
    });

    const startTs = performance.now();
    const maxDurationMs = 960;
    let rafId = 0;

    const render = (now) => {
      const elapsedSec = (now - startTs) / 1000;
      ctx.clearRect(0, 0, cssW, cssH);

      // Draw soft smoke puffs first
      for (let i = 0; i < smokePuffs.length; i += 1) {
        const s = smokePuffs[i];
        const age = elapsedSec - s.delay;
        if (age <= 0 || age >= s.life) continue;
        const p = age / s.life;
        const easeOut = 1 - Math.pow(1 - p, 2);

        const curX = s.x + s.vx * easeOut * s.life + Math.sin(age * 4 + s.driftPhase) * 8;
        const curY = s.y + s.vy * easeOut * s.life;
        const radius = s.r0 + s.rGrow * easeOut;
        const fade = p < 0.2 ? p / 0.2 : Math.pow(1 - (p - 0.2) / 0.8, 1.4);
        const a = Math.max(0, s.alpha * fade);

        const grad = ctx.createRadialGradient(curX, curY, 0, curX, curY, radius);
        grad.addColorStop(0, `${smokeColor}${a.toFixed(3)})`);
        grad.addColorStop(0.55, `${smokeColor}${(a * 0.45).toFixed(3)})`);
        grad.addColorStop(1, `${smokeColor}0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(curX, curY, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw fine wind-blown dust particles on top
      for (let i = 0; i < dustParticles.length; i += 1) {
        const d = dustParticles[i];
        const age = elapsedSec - d.delay;
        if (age <= 0 || age >= d.life) continue;
        const p = age / d.life;
        const accel = p * p * 0.45 + p * 0.55;

        const curX = d.x + d.vx * accel * d.life;
        const curY =
          d.y + d.vy * accel * d.life + Math.sin(age * d.wobbleFreq + d.phase) * d.wobbleAmp * p;
        const curSize = d.size * (1 - p * 0.48);
        const fade = p < 0.12 ? p / 0.12 : Math.pow(1 - (p - 0.12) / 0.88, 1.5);
        const a = Math.max(0, d.alpha * fade);

        ctx.fillStyle = `${d.color}${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(curX, curY, curSize, 0, Math.PI * 2);
        ctx.fill();
      }

      if (now - startTs < maxDurationMs) {
        rafId = requestAnimationFrame(render);
      } else {
        onDone(effect.id);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [effect, onDone]);

  if (!effect?.rect) return null;

  return (
    <canvas
      ref={canvasRef}
      className="dust-dissolve-canvas"
      style={{
        left: `${effect.rect.left - 24}px`,
        top: `${effect.rect.top - 120}px`
      }}
    />
  );
}

export default function DustDissolvePortal({ effects, onDone }) {
  if (!effects || effects.length === 0) return null;
  return createPortal(
    <>
      {effects.map((fx) => (
        <DustEffectInstance key={fx.id} effect={fx} onDone={onDone} />
      ))}
    </>,
    document.body
  );
}
