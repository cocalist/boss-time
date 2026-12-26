import React, { useEffect, useRef, useState } from 'react';

export default function HoldWaterButton({
  as = 'button',
  durationMs = 5000,
  onComplete,
  className = '',
  innerClassName = '',
  title,
  children
}) {
  const [holding, setHolding] = useState(false);
  const waterRef = useRef(null);
  const rafRef = useRef(null);
  const resetTimerRef = useRef(null);
  const startRef = useRef(0);
  const completedRef = useRef(false);

  const cancel = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setHolding(false);
    if (waterRef.current) {
      waterRef.current.style.transition = 'width 0.28s ease';
      waterRef.current.style.width = '0%';
    }
  };

  useEffect(() => {
    const handleUp = () => {
      if (!completedRef.current) cancel();
    };
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mouseup', handleUp);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const step = (ts) => {
    const elapsed = ts - startRef.current;
    const pct = Math.min(100, (elapsed / durationMs) * 100);
    if (waterRef.current) {
      waterRef.current.style.width = `${pct}%`;
    }
    if (elapsed >= durationMs) {
      completedRef.current = true;
      rafRef.current = null;
      setHolding(false);
      onComplete?.();
      resetTimerRef.current = setTimeout(() => {
        if (waterRef.current) {
          waterRef.current.style.transition = 'width 0.35s ease';
          waterRef.current.style.width = '0%';
        }
      }, 160);
    } else {
      rafRef.current = requestAnimationFrame(step);
    }
  };

  const handleStart = (e) => {
    if (e.type === 'mousedown' && e.button !== 0) return;
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    completedRef.current = false;
    startRef.current = performance.now();
    if (waterRef.current) {
      waterRef.current.style.transition = 'none';
      waterRef.current.style.width = '0%';
    }
    setHolding(true);
    rafRef.current = requestAnimationFrame(step);
  };

  const handleEnd = () => {
    if (!completedRef.current) cancel();
  };

  if (as === 'div') {
    return (
      <div
        className={`${className}${holding ? ' holding' : ''}`}
        title={title}
        onMouseDown={handleStart}
        onTouchStart={handleStart}
        onMouseLeave={handleEnd}
        onTouchEnd={handleEnd}
        onTouchCancel={handleEnd}
      >
        <div className={innerClassName}>
          <span className="water-fill" ref={waterRef}>
            <span className="water-crest" />
          </span>
          <span className="btn-label">{children}</span>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`${className}${holding ? ' holding' : ''}`}
      title={title}
      onMouseDown={handleStart}
      onTouchStart={handleStart}
      onMouseLeave={handleEnd}
      onTouchEnd={handleEnd}
      onTouchCancel={handleEnd}
    >
      <span className="water-fill" ref={waterRef}>
        <span className="water-crest" />
      </span>
      <span className="btn-label">{children}</span>
    </button>
  );
}
