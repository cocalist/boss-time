let measureCtx = null;

function getMeasureCtx() {
  if (!measureCtx && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }
  return measureCtx;
}

export function getCaretIndexAtClick(inputEl, boxEl, clientX) {
  const text = inputEl?.value || '';
  if (!text || !boxEl) return 0;

  const ctx = getMeasureCtx();
  if (!ctx) return text.length;

  const style = window.getComputedStyle(inputEl);
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

  const rect = boxEl.getBoundingClientRect();
  const boxStyle = window.getComputedStyle(boxEl);
  const padLeft = parseFloat(boxStyle.paddingLeft) || 0;
  const padRight = parseFloat(boxStyle.paddingRight) || 0;
  const contentWidth = rect.width - padLeft - padRight;
  const totalTextWidth = ctx.measureText(text).width;

  let textStartX = rect.left + padLeft;
  if (style.textAlign === 'center') {
    textStartX = rect.left + padLeft + Math.max(0, (contentWidth - totalTextWidth) / 2);
  } else if (style.textAlign === 'right') {
    textStartX = rect.right - padRight - totalTextWidth;
  }

  const relX = clientX - textStartX;
  if (relX <= 0) return 0;
  if (relX >= totalTextWidth) return text.length;

  let bestIdx = text.length;
  let minDist = Infinity;
  for (let i = 0; i <= text.length; i += 1) {
    const w = ctx.measureText(text.slice(0, i)).width;
    const dist = Math.abs(w - relX);
    if (dist < minDist) {
      minDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function focusAtClickPosition(inputEl, boxEl, clientX) {
  if (!inputEl || !boxEl) return;
  if (window.getSelection) {
    try {
      window.getSelection().removeAllRanges();
    } catch (_) {}
  }
  const idx = getCaretIndexAtClick(inputEl, boxEl, clientX);
  inputEl.focus();
  requestAnimationFrame(() => {
    try {
      inputEl.setSelectionRange(idx, idx);
    } catch (_) {}
  });
}
