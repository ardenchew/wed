import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GUEST_LIMITS } from '../guests/shared';
import type { GuestPolaroid } from '../types';

interface AdminPolaroidListProps {
  polaroids: GuestPolaroid[];
  onChange: (polaroids: GuestPolaroid[]) => void;
}

interface Drag {
  from: number;
  to: number;
  /** How far the dragged row has moved, and the distance from one row to the next, in px. */
  offset: number;
  step: number;
}

/** How close to the top or bottom of the dialog a drag starts scrolling it, and how fast. */
const SCROLL_EDGE = 60;
const SCROLL_SPEED = 10;

function move<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

/** A guest's polaroids, reordered by dragging a row's handle or with the arrow keys on it. */
export function AdminPolaroidList({ polaroids, onChange }: AdminPolaroidListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => () => stopRef.current?.(), []);

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    onChange(move(polaroids, from, to));
    setAnnouncement(`Moved to position ${to + 1} of ${polaroids.length}.`);
    // Rows are keyed by position, so focus follows the polaroid to its new row.
    listRef.current?.children[to].querySelector('button')?.focus();
  };

  // Rows only shift visually during a drag; the order itself changes on drop.
  const startDrag = (event: PointerEvent<HTMLButtonElement>, from: number) => {
    const rows = listRef.current?.children;
    if (stopRef.current || event.button !== 0 || !rows || rows.length < 2) return;
    event.preventDefault(); // no text selection
    const handle = event.currentTarget;
    const { pointerId, clientY: startY } = event;
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(pointerId);

    const last = rows.length - 1;
    const step = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
    const scroller = scrollParent(handle);
    const startScroll = scroller?.scrollTop ?? 0;
    let pointerY = startY;
    let to = from;
    let frame = 0;

    const update = () => {
      const moved = pointerY - startY + (scroller?.scrollTop ?? 0) - startScroll;
      const offset = Math.max(-from * step, Math.min((last - from) * step, moved));
      to = from + Math.round(offset / step);
      setDrag({ from, to, offset, step });
    };
    const autoScroll = () => {
      frame = requestAnimationFrame(autoScroll);
      if (!scroller || pointerY === startY) return;
      const { top, bottom } = scroller.getBoundingClientRect();
      const before = scroller.scrollTop;
      // Only towards somewhere the row can still go.
      if (pointerY < top + SCROLL_EDGE && to > 0) scroller.scrollTop -= SCROLL_SPEED;
      else if (pointerY > bottom - SCROLL_EDGE && to < last) scroller.scrollTop += SCROLL_SPEED;
      if (scroller.scrollTop !== before) update();
    };
    const listeners = new AbortController();
    const stop = () => {
      stopRef.current = null;
      listeners.abort();
      cancelAnimationFrame(frame);
      setDrag(null);
    };
    const on = (type: 'pointermove' | 'pointerup' | 'pointercancel', listener: () => void) =>
      handle.addEventListener(
        type,
        (e: globalThis.PointerEvent) => {
          if (e.pointerId !== pointerId) return;
          pointerY = e.clientY;
          listener();
        },
        { signal: listeners.signal },
      );
    on('pointermove', update);
    on('pointerup', () => {
      update();
      stop();
      reorder(from, to);
    });
    on('pointercancel', stop);

    stopRef.current = stop;
    frame = requestAnimationFrame(autoScroll);
    setDrag({ from, to, offset: 0, step });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (stopRef.current) {
      // Escape drops the row back where it was, rather than closing the dialog.
      if (event.key === 'Escape') stopRef.current();
      event.preventDefault();
      return;
    }
    const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : index;
    if (to === index) return;
    event.preventDefault();
    if (to < 0 || to >= polaroids.length) return;
    reorder(index, to);
  };

  const shift = (index: number): number => {
    if (!drag) return 0;
    if (index === drag.from) return drag.offset;
    if (index > drag.from && index <= drag.to) return -drag.step;
    if (index < drag.from && index >= drag.to) return drag.step;
    return 0;
  };

  const setField = (index: number, field: keyof GuestPolaroid, value: string) =>
    onChange(polaroids.map((polaroid, i) => (i === index ? { ...polaroid, [field]: value } : polaroid)));

  return (
    <>
      <div ref={listRef} className={drag ? 'admin-polaroids--dragging' : undefined}>
        {polaroids.map((polaroid, index) => (
          <div
            key={index}
            className={`admin-polaroid${drag?.from === index ? ' admin-polaroid--dragged' : ''}`}
            style={drag ? { transform: `translateY(${shift(index)}px)` } : undefined}
          >
            <button
              type="button"
              className="admin-polaroid__handle"
              aria-label={`Reorder polaroid ${index + 1}: drag, or press the up and down arrow keys`}
              title="Drag to reorder"
              disabled={polaroids.length < 2}
              onPointerDown={(e) => startDrag(e, index)}
              onKeyDown={(e) => handleKeyDown(e, index)}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                {[3, 8, 13].map((y) => (
                  <g key={y}>
                    <circle cx="5.5" cy={y} r="1.4" />
                    <circle cx="10.5" cy={y} r="1.4" />
                  </g>
                ))}
              </svg>
            </button>
            <input
              aria-label={`Polaroid ${index + 1} image id`}
              placeholder="wed/guests/…"
              value={polaroid.publicId}
              maxLength={GUEST_LIMITS.publicId}
              spellCheck={false}
              onChange={(e) => setField(index, 'publicId', e.target.value)}
            />
            <input
              aria-label={`Polaroid ${index + 1} date`}
              placeholder="Date, e.g. 1 29 2022"
              value={polaroid.dateText}
              maxLength={GUEST_LIMITS.dateText}
              onChange={(e) => setField(index, 'dateText', e.target.value)}
            />
            <button
              type="button"
              className="admin-link"
              onClick={() => onChange(polaroids.filter((_, i) => i !== index))}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <p className="visually-hidden" role="status">
        {announcement}
      </p>
    </>
  );
}
