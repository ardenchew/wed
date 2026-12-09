import { useLayoutEffect, useRef, useState } from 'react';

interface NotchedFrameProps {
  /** Radius of the paper's scooped corners (px); the card's CSS cuts the same notch. */
  notch: number;
  /** Distance of each rule in from the paper's edge (px), outermost first. */
  insets: number[];
  className?: string;
}

/**
 * Rules printed round a card with scooped (concave) corners, each following the notch at its own
 * distance in. Drawn in px from the card's measured size, so the corners stay true at any width.
 */
export function NotchedFrame({ notch, insets, className = '' }: NotchedFrameProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const card = ref.current?.parentElement;
    if (!card) return;
    // offset* ignores transforms, so the frame isn't redrawn while the card is scaled in the envelope.
    const update = () =>
      setSize((prev) =>
        prev && prev.w === card.offsetWidth && prev.h === card.offsetHeight
          ? prev
          : { w: card.offsetWidth, h: card.offsetHeight },
      );
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(card);
    return () => observer?.disconnect();
  }, []);

  const path = (d: number) => {
    if (!size) return '';
    const { w, h } = size;
    // Each rule's corner is an arc round the card's corner, a radius `d` larger than the notch.
    const r = notch + d;
    const a = Math.sqrt(r * r - d * d);
    const f = (n: number) => n.toFixed(2);
    return [
      `M${f(a)} ${f(d)}`,
      `H${f(w - a)}`,
      `A${f(r)} ${f(r)} 0 0 0 ${f(w - d)} ${f(a)}`,
      `V${f(h - a)}`,
      `A${f(r)} ${f(r)} 0 0 0 ${f(w - a)} ${f(h - d)}`,
      `H${f(a)}`,
      `A${f(r)} ${f(r)} 0 0 0 ${f(d)} ${f(h - a)}`,
      `V${f(a)}`,
      `A${f(r)} ${f(r)} 0 0 0 ${f(a)} ${f(d)}`,
      'Z',
    ].join('');
  };

  return (
    <svg
      ref={ref}
      className={`notched-frame ${className}`.trim()}
      width={size?.w ?? 0}
      height={size?.h ?? 0}
      aria-hidden="true"
      focusable="false"
    >
      {size && insets.map((d, i) => <path key={d} className={`notched-frame__rule notched-frame__rule--${i}`} d={path(d)} />)}
    </svg>
  );
}
