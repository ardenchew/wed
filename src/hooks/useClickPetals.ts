import { RefObject, useEffect } from 'react';
import { prefersReducedMotion } from './useEnvelopeState';

/** California poppy oranges, from a deep one to a pale golden one. */
const PETAL_COLORS = ['#e8892e', '#f4ad4c', '#d9692a', '#f0983a'];
const PETALS = 7;
const PETAL_MS = 1700;
/** Most bursts on screen at once; a flurry of clicks drops the oldest. */
const MAX_BURSTS = 8;

/** Clicks on these aren't on the bare paper. (The letter and keepsakes only count once they're out:
 * tucked in the sealed envelope, the letter can reach below it, over blank paper.) */
const NOT_PAPER = [
  'a, button, input, textarea, select, label, dialog, [role="menu"], .home-header',
  '.letter-envelope[data-phase="open"] .letter',
  '.letter-envelope[data-phase="open"] .letter-envelope__photos',
  // The keepsakes laid out with the letter (the details tag is a link, already covered).
  '.letter-envelope[data-phase="open"] :is(.napkin, .place-card)',
].join(', ');

/** Buttons whose click still tosses petals: the sealed envelope. */
const PETAL_BUTTONS = '.letter-envelope__open';

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * A small toss of poppy petals wherever the guest clicks on the bare paper of the page
 * under `rootRef`: not on the green frame round it (`frameSelector`, whose border is the frame), and
 * not on anything that does something when clicked. The petals float up a little, then tumble and
 * sway as they drift down. Only `transform` and `opacity` are
 * animated, and each burst removes itself when it's done. With reduced motion a few petals appear
 * in place and fade, without moving.
 */
export function useClickPetals(rootRef: RefObject<HTMLElement | null>, frameSelector: string) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const bursts: HTMLElement[] = [];

    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      // The sealed envelope is a button, but opening it tosses petals too.
      if (event.target.closest(NOT_PAPER) && !event.target.closest(PETAL_BUTTONS)) return;
      if (window.getSelection()?.toString()) return;

      // Inside the frame's border, i.e. on the paper rather than the green.
      const frame = root.querySelector<HTMLElement>(frameSelector);
      if (frame) {
        const style = getComputedStyle(frame);
        const { clientX: x, clientY: y } = event;
        if (
          x < parseFloat(style.borderLeftWidth) ||
          x > window.innerWidth - parseFloat(style.borderRightWidth) ||
          y < parseFloat(style.borderTopWidth) ||
          y > window.innerHeight - parseFloat(style.borderBottomWidth)
        ) {
          return;
        }
      }

      const burst = document.createElement('div');
      burst.className = 'click-petals';
      burst.setAttribute('aria-hidden', 'true');
      burst.style.left = `${event.clientX}px`;
      burst.style.top = `${event.clientY}px`;
      root.appendChild(burst);
      bursts.push(burst);
      if (bursts.length > MAX_BURSTS) bursts.shift()?.remove();

      const still = prefersReducedMotion();
      const animations: Animation[] = [];

      for (let i = 0; i < (still ? 3 : PETALS); i += 1) {
        const petal = document.createElement('span');
        petal.className = 'click-petals__petal';
        petal.style.setProperty('--petal', PETAL_COLORS[i % PETAL_COLORS.length]);
        burst.appendChild(petal);
        // Spread across the top half of a circle, then drift down with a sway either side.
        const angle = -Math.PI / 2 + ((i + 0.5) / PETALS - 0.5) * Math.PI * 1.1 + rand(-0.2, 0.2);
        const reach = rand(26, 44);
        const x1 = Math.cos(angle) * reach;
        const y1 = Math.sin(angle) * reach;
        const sway = rand(10, 18) * (Math.random() < 0.5 ? -1 : 1);
        const fall = rand(60, 95);
        const spin = rand(140, 320) * (Math.random() < 0.5 ? -1 : 1);
        const start = rand(0, 360);
        const at = (x: number, y: number, turn: number, flip: number) =>
          `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(start + turn).toFixed(0)}deg) scaleY(${flip.toFixed(2)})`;
        animations.push(
          petal.animate(
            still
              ? [
                  { transform: at(x1 * 0.6, y1 * 0.6, 0, 1), opacity: 0.8 },
                  { transform: at(x1 * 0.6, y1 * 0.6, 0, 1), opacity: 0 },
                ]
              : [
                  { transform: at(0, 0, 0, 1), opacity: 0 },
                  { transform: at(x1, y1, spin * 0.25, 0.85), opacity: 1, offset: 0.2 },
                  { transform: at(x1 + sway, y1 + fall * 0.35, spin * 0.5, -0.75), opacity: 0.95, offset: 0.45 },
                  { transform: at(x1 - sway * 0.6, y1 + fall * 0.7, spin * 0.75, 0.9), opacity: 0.85, offset: 0.72 },
                  { transform: at(x1 + sway * 0.4, y1 + fall, spin, -0.6), opacity: 0 },
                ],
            { duration: still ? 700 : PETAL_MS * rand(0.9, 1.1), easing: 'cubic-bezier(0.25, 0.6, 0.4, 1)', fill: 'forwards' },
          ),
        );
      }

      Promise.all(animations.map((animation) => animation.finished))
        .catch(() => undefined)
        .finally(() => {
          burst.remove();
          const index = bursts.indexOf(burst);
          if (index >= 0) bursts.splice(index, 1);
        });
    };

    root.addEventListener('click', onClick);
    return () => {
      root.removeEventListener('click', onClick);
      bursts.forEach((burst) => burst.remove());
    };
  }, [rootRef, frameSelector]);
}
