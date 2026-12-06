import { RefObject, useEffect } from 'react';
import { prefersReducedMotion } from './useEnvelopeState';

/** The headline's palette: Golden Gate orange, twilight blue-violet, a warm gold. */
const COLORS = ['#c4402d', '#5d61a0', '#c99a3a'];
const PARTICLES = 14;
const DURATION_MS = 950;
/** Most bursts on screen at once; a flurry of clicks drops the oldest. */
const MAX_BURSTS = 8;

/** Clicks on these aren't on the bare paper. (The letter and photos only count once they're out:
 * tucked in the sealed envelope, the letter can reach below it, over blank paper.) */
const NOT_PAPER = [
  'a, button, input, textarea, select, label, dialog, [role="menu"], .home-header',
  '.letter-envelope[data-phase="open"] .letter',
  '.letter-envelope[data-phase="open"] .letter-envelope__photos',
].join(', ');

/**
 * A small firework wherever the guest clicks on the bare paper of the page under `rootRef`: not on
 * the green frame round it (`frameSelector`, whose border is the frame), and not on anything that
 * does something when clicked. Only `transform` and `opacity` are animated, and each burst removes
 * itself when it's done. With reduced motion the sparks appear in place and fade, without flying.
 */
export function useClickFireworks(rootRef: RefObject<HTMLElement | null>, frameSelector: string) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const bursts: HTMLElement[] = [];

    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      if (event.target.closest(NOT_PAPER)) return;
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
      burst.className = 'click-firework';
      burst.setAttribute('aria-hidden', 'true');
      burst.style.left = `${event.clientX}px`;
      burst.style.top = `${event.clientY}px`;
      root.appendChild(burst);
      bursts.push(burst);
      if (bursts.length > MAX_BURSTS) bursts.shift()?.remove();

      const still = prefersReducedMotion();
      const main = COLORS[Math.floor(Math.random() * COLORS.length)];
      const accent = COLORS[(COLORS.indexOf(main) + 1 + Math.floor(Math.random() * 2)) % COLORS.length];
      const turn = Math.random() * Math.PI * 2;
      const animations: Animation[] = [];

      for (let i = 0; i < PARTICLES; i += 1) {
        const spark = document.createElement('span');
        spark.className = 'click-firework__spark';
        spark.style.background = i % 3 === 0 ? accent : main;
        burst.appendChild(spark);
        const angle = turn + (i / PARTICLES) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
        const reach = 30 + Math.random() * 22;
        const dx = Math.cos(angle) * reach;
        const dy = Math.sin(angle) * reach;
        // Sparks are drawn as short streaks pointing the way they fly.
        const spin = `rotate(${angle}rad)`;
        const at = (k: number, drop = 0) => `translate(${(dx * k).toFixed(1)}px, ${(dy * k + drop).toFixed(1)}px) ${spin}`;
        animations.push(
          spark.animate(
            still
              ? [
                  { transform: `${at(0.8)} scaleX(1)`, opacity: 1 },
                  { transform: `${at(0.8)} scaleX(1)`, opacity: 0 },
                ]
              : [
                  { transform: `${at(0)} scaleX(0.4)`, opacity: 1 },
                  { transform: `${at(0.85)} scaleX(1)`, opacity: 1, offset: 0.55 },
                  { transform: `${at(1, 10)} scaleX(0.3)`, opacity: 0 },
                ],
            { duration: DURATION_MS, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
          ),
        );
      }
      if (!still) {
        const flash = document.createElement('span');
        flash.className = 'click-firework__flash';
        flash.style.background = main;
        burst.appendChild(flash);
        animations.push(
          flash.animate(
            [
              { transform: 'scale(0.2)', opacity: 0.9 },
              { transform: 'scale(1)', opacity: 0 },
            ],
            { duration: 380, easing: 'ease-out', fill: 'forwards' },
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
