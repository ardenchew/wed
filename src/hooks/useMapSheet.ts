import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MapCover } from '../utils/mapGlide';

/** Where the list rests over the map: a peek at the bottom, about half the screen, or all of it. */
export type SheetStop = 'peek' | 'half' | 'full';

/** Matches `--sheet-half` in the styles. */
const HALF_OF_SCREEN = 0.5;

/** Room over the sheet for the floating plane button, so the map never puts a pin behind it. */
const BUTTON_ROOM_PX = 62;

/** A px length set on the sheet's page in the styles, such as `--sheet-peek`. */
const cssPx = (element: HTMLElement, name: string) =>
  parseFloat(getComputedStyle(element).getPropertyValue(name)) || 0;

/** A mouse has to move this far before it's a drag and not a click. */
const MOUSE_SLOP_PX = 5;
/** How far ahead a flick carries the sheet, in ms at the speed it was let go. */
const FLICK_MS = 180;
/** Pulling a chosen place's card down this far, or flicking it this fast (px/ms), puts it away. */
const DISMISS_PX = 60;
const DISMISS_SPEED = 0.35;

type Drag = {
  x: number;
  y: number;
  /** Where the sheet was, in px down from fully open. */
  from: number;
  inList: boolean;
  slop: number;
  state: 'undecided' | 'dragging' | 'not-ours';
  lastY: number;
  lastTime: number;
  speed: number;
};

/**
 * The Info page's list as a sheet over the map (phones): drag it, flick it, or tap its handle to
 * move between its stops. While a place is chosen (`cardId`) the sheet is just as tall as that
 * place's card, and goes back to where it was when the card closes.
 *
 * The stops themselves are CSS (`data-stop`), so they hold through rotation and resizing; this
 * only moves the sheet by hand during a drag.
 */
export function useMapSheet({
  enabled,
  cardId,
  onDismissCard,
}: {
  enabled: boolean;
  /** The place whose card the sheet is showing, if any. */
  cardId: string | null;
  /** The card was pulled down. */
  onDismissCard: () => void;
}) {
  const cardOpen = cardId !== null;
  const [stop, setStop] = useState<SheetStop>('peek');
  const sheetRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const cardHeight = useRef(0);
  const latest = useRef({ stop, cardOpen, onDismissCard });

  // Before the map's own effects run, which ask how much of it the sheet covers.
  useLayoutEffect(() => {
    latest.current = { stop, cardOpen, onDismissCard };
  });

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const head = headRef.current;
    const content = contentRef.current;
    const page = sheet?.parentElement;
    if (!enabled || !cardOpen || !page || !head || !content) return;
    const measure = () => {
      cardHeight.current = head.offsetHeight + content.offsetHeight + 16;
      // On the page rather than the sheet: the plane button rides on top of the card too.
      page.style.setProperty('--card-h', `${cardHeight.current}px`);
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(content);
    return () => resized.disconnect();
    // By place: moving from one to another needs the new height at once, for the map to clear it.
  }, [enabled, cardId, cardOpen]);

  // Closing a card goes back to the same spot in the list.
  const listScroll = useRef(0);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!enabled || !cardOpen || !list) return;
    list.scrollTop = 0;
    return () => {
      // The list is whole again by the next frame.
      requestAnimationFrame(() => {
        list.scrollTop = listScroll.current;
      });
    };
  }, [enabled, cardOpen]);
  /** Call just before choosing a place, while the whole list is still there. */
  const rememberScroll = useCallback(() => {
    if (!latest.current.cardOpen) listScroll.current = listRef.current?.scrollTop ?? 0;
  }, []);
  const forgetScroll = useCallback(() => {
    listScroll.current = 0;
  }, []);

  useEffect(() => {
    const sheet = sheetRef.current;
    const list = listRef.current;
    if (!enabled || !sheet || !list) return;
    let drag: Drag | null = null;

    const start = (x: number, y: number, target: EventTarget | null, slop: number) => {
      const transform = getComputedStyle(sheet).transform;
      drag = {
        x,
        y,
        from: transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42,
        inList: list.contains(target as Node),
        slop,
        state: 'undecided',
        lastY: y,
        lastTime: performance.now(),
        speed: 0,
      };
    };

    /** Returns whether the sheet took the move, rather than leaving it to scroll the list. */
    const move = (x: number, y: number): boolean => {
      if (!drag) return false;
      const dx = x - drag.x;
      const dy = y - drag.y;
      if (drag.state === 'undecided') {
        if (Math.hypot(dx, dy) <= drag.slop) return false;
        // Fully open, the list scrolls; only pulling down from its very top moves the sheet.
        const scrolls = drag.inList && drag.from < 1 && !(dy > 0 && list.scrollTop <= 0);
        drag.state = scrolls || Math.abs(dx) > Math.abs(dy) ? 'not-ours' : 'dragging';
        if (drag.state === 'dragging') sheet.classList.add('travel__panel--dragging');
      }
      if (drag.state !== 'dragging') return false;
      const now = performance.now();
      if (now > drag.lastTime) drag.speed = (y - drag.lastY) / (now - drag.lastTime);
      drag.lastY = y;
      drag.lastTime = now;
      const highest = latest.current.cardOpen ? drag.from : 0;
      const lowest = Math.max(0, sheet.offsetHeight - cssPx(sheet, '--sheet-peek'));
      const at = Math.min(Math.max(highest, drag.from + dy), Math.max(highest, lowest));
      sheet.style.transform = `translateY(${at}px)`;
      return true;
    };

    /** Returns whether it was a drag. */
    const end = (cancelled = false): boolean => {
      const ended = drag;
      drag = null;
      if (!ended || ended.state !== 'dragging') return false;
      sheet.classList.remove('travel__panel--dragging');
      sheet.style.transform = '';
      if (cancelled) return true;
      // Held still before letting go: not a flick.
      const speed = performance.now() - ended.lastTime > 80 ? 0 : ended.speed;
      const moved = ended.lastY - ended.y;
      if (latest.current.cardOpen) {
        if (speed > DISMISS_SPEED || (moved > DISMISS_PX && speed >= 0)) {
          setStop('peek');
          latest.current.onDismissCard();
        }
        return true;
      }
      const height = sheet.offsetHeight;
      const aim = ended.from + moved + speed * FLICK_MS;
      const stops: [SheetStop, number][] = [
        ['full', 0],
        ['half', Math.max(0, height - window.innerHeight * HALF_OF_SCREEN)],
        ['peek', Math.max(0, height - cssPx(sheet, '--sheet-peek'))],
      ];
      stops.sort((a, b) => Math.abs(a[1] - aim) - Math.abs(b[1] - aim));
      setStop(stops[0][0]);
      return true;
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 1) end(true);
      else start(event.touches[0].clientX, event.touches[0].clientY, event.target, 0);
    };
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (move(touch.clientX, touch.clientY) && event.cancelable) event.preventDefault();
    };
    const onTouchEnd = () => void end();
    const onTouchCancel = () => void end(true);

    let justDragged = false;
    const onMouseDown = (event: MouseEvent) => {
      justDragged = false;
      if (event.button === 0) start(event.clientX, event.clientY, event.target, MOUSE_SLOP_PX);
    };
    const onMouseMove = (event: MouseEvent) => {
      if (move(event.clientX, event.clientY)) event.preventDefault();
    };
    const onMouseUp = () => {
      justDragged = end();
    };
    // Letting go of a drag over a card or the handle isn't a click on it.
    const onClick = (event: MouseEvent) => {
      if (!justDragged) return;
      justDragged = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY > 0 && !latest.current.cardOpen) setStop('full');
    };

    sheet.addEventListener('touchstart', onTouchStart, { passive: true });
    sheet.addEventListener('touchmove', onTouchMove, { passive: false });
    sheet.addEventListener('touchend', onTouchEnd);
    sheet.addEventListener('touchcancel', onTouchCancel);
    sheet.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    sheet.addEventListener('click', onClick, true);
    sheet.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      end(true);
      sheet.removeEventListener('touchstart', onTouchStart);
      sheet.removeEventListener('touchmove', onTouchMove);
      sheet.removeEventListener('touchend', onTouchEnd);
      sheet.removeEventListener('touchcancel', onTouchCancel);
      sheet.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      sheet.removeEventListener('click', onClick, true);
      sheet.removeEventListener('wheel', onWheel);
    };
  }, [enabled]);

  /** How much of the map is behind the controls above it and the sheet below, in px. */
  const getCover = useCallback((): MapCover => {
    const sheet = sheetRef.current;
    if (!sheet) return { top: 0, bottom: 0 };
    const { stop: at, cardOpen: card } = latest.current;
    const peek = cssPx(sheet, '--sheet-peek');
    // Fully open there's no map to see: treat it as it'll be once the sheet is back down.
    const shown = card ? cardHeight.current : at === 'half' ? window.innerHeight * HALF_OF_SCREEN : peek;
    // The map itself stops at the peeking sheet's top edge.
    return { top: sheet.offsetTop, bottom: Math.max(0, Math.min(sheet.offsetHeight, shown) - peek) + BUTTON_ROOM_PX };
  }, []);

  return { stop, setStop, sheetRef, headRef, listRef, contentRef, getCover, rememberScroll, forgetScroll };
}
