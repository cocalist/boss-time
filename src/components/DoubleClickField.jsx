import React, { useCallback, useMemo, useRef, useState } from 'react';
import { focusAtClickPosition } from '../utils/caret';
import AutocompletePortal from './AutocompletePortal';

export default function DoubleClickField({
  value,
  displayText,
  placeholder,
  inputPlaceholder,
  prefix,
  className = '',
  tabular = false,
  numericOnly = false,
  maxLength,
  title = '더블클릭 입력',
  getCandidates,
  onCommit,
  onInteraction,
  onSingleClick,
  stopDblClickPropagation = false
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const [acOpen, setAcOpen] = useState(false);
  const [acIdx, setAcIdx] = useState(0);
  const [anchorRect, setAnchorRect] = useState(null);

  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const singleClickTimerRef = useRef(null);

  const candidates = useMemo(() => {
    if (!getCandidates || !editing) return [];
    const q = String(draft || '').trim().toLowerCase();
    return getCandidates(q);
  }, [getCandidates, editing, draft]);

  const closeAc = useCallback(() => setAcOpen(false), []);

  const commit = useCallback(
    (finalValue) => {
      setEditing(false);
      setAcOpen(false);
      onCommit(finalValue);
    },
    [onCommit]
  );

  const handleClick = (e) => {
    if (editing || !onSingleClick) return;
    clearTimeout(singleClickTimerRef.current);
    singleClickTimerRef.current = setTimeout(() => {
      onSingleClick(e);
    }, 210);
  };

  const handleDoubleClick = (e) => {
    e.preventDefault();
    if (stopDblClickPropagation) e.stopPropagation();
    clearTimeout(singleClickTimerRef.current);
    onInteraction?.();

    const initial = value == null ? '' : String(value);
    setDraft(initial);
    setEditing(true);
    setAcIdx(0);

    const clickX = e.clientX;
    requestAnimationFrame(() => {
      if (inputRef.current && boxRef.current) {
        inputRef.current.value = initial;
        focusAtClickPosition(inputRef.current, boxRef.current, clickX);
        if (getCandidates) {
          setAnchorRect(boxRef.current.getBoundingClientRect());
          setAcOpen(true);
        }
      }
    });
  };

  const handleChange = (e) => {
    onInteraction?.();
    let next = e.target.value;
    if (numericOnly) next = next.replace(/[^\d]/g, '');
    setDraft(next);
    if (getCandidates) {
      setAcIdx(0);
      if (boxRef.current) setAnchorRect(boxRef.current.getBoundingClientRect());
      setAcOpen(true);
    }
  };

  const handleKeyDown = (e) => {
    const hasAc = Boolean(getCandidates && acOpen && candidates.length > 0);
    if (e.key === 'ArrowDown' && getCandidates) {
      e.preventDefault();
      if (!acOpen) {
        setAcIdx(0);
        if (boxRef.current) setAnchorRect(boxRef.current.getBoundingClientRect());
        setAcOpen(true);
      } else {
        setAcIdx((prev) => (prev + 1) % candidates.length);
      }
      return;
    }
    if (e.key === 'ArrowUp' && getCandidates) {
      e.preventDefault();
      if (!acOpen) {
        setAcIdx(Math.max(0, candidates.length - 1));
        if (boxRef.current) setAnchorRect(boxRef.current.getBoundingClientRect());
        setAcOpen(true);
      } else {
        setAcIdx((prev) => (prev - 1 + candidates.length) % candidates.length);
      }
      return;
    }
    if (e.key === 'Tab' && hasAc) {
      e.preventDefault();
      const chosen = candidates[acIdx] || candidates[0];
      if (chosen) commit(chosen.label);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (hasAc) {
        const chosen = candidates[acIdx] || candidates[0];
        if (chosen) {
          commit(chosen.label);
          return;
        }
      }
      commit(draft);
      return;
    }
    if (e.key === 'Escape') {
      setEditing(false);
      setAcOpen(false);
    }
  };

  const handleBlur = () => {
    setTimeout(() => {
      setEditing((isEd) => {
        if (isEd) {
          onCommit(inputRef.current ? inputRef.current.value : draft);
        }
        return false;
      });
      setAcOpen(false);
    }, 120);
  };

  const isEmpty = !displayText;

  return (
    <>
      <div
        ref={boxRef}
        className={`dbl-box${editing ? ' editing' : ''}${className ? ` ${className}` : ''}`}
        title={title}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
      >
        {prefix && <span className="dbl-prefix">{prefix}</span>}
        <span className={`dbl-display${tabular ? ' tabular' : ''}${isEmpty ? ' placeholder' : ''}`}>
          {displayText || placeholder}
        </span>
        <input
          ref={inputRef}
          className={`dbl-input${tabular ? ' tabular' : ''}`}
          type="text"
          value={draft}
          maxLength={maxLength}
          placeholder={inputPlaceholder || placeholder}
          autoComplete="off"
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        />
      </div>

      {getCandidates && (
        <AutocompletePortal
          open={editing && acOpen}
          anchorRect={anchorRect}
          items={candidates}
          selectedIdx={acIdx}
          onSelect={(label) => commit(label)}
          onClose={closeAc}
        />
      )}
    </>
  );
}
