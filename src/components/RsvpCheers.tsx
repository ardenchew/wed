import { useId, useState } from 'react';

/**
 * Two watercolour champagne flutes for the RSVP confirmation: they swing in from each side,
 * touch once with a little sparkle and a few bubbles, then settle touching. Clicking them clinks
 * again (a fresh mount of the SVG restarts its CSS animations).
 *
 * Plain SVG plus CSS (index.css, "RSVP: confirmation"): the watercolour look is one filter that
 * wobbles the edges, softens them and mottles the pigment. Reduced motion shows the final pose.
 */
export function RsvpCheers() {
  // useId may contain characters that don't belong in url(#…); keep only the safe ones.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const wash = `rsvp-cheers-wash-${uid}`;
  const [round, setRound] = useState(0);

  return (
    <button
      type="button"
      className="rsvp-cheers-replay"
      aria-label="Clink the glasses again"
      onClick={() => setRound((n) => n + 1)}
    >
      <svg
        key={round}
        className={`rsvp-cheers${round > 0 ? ' rsvp-cheers--again' : ''}`}
        viewBox="30 -14 140 154"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <filter id={wash} x="-20%" y="-20%" width="140%" height="140%">
            {/* Uneven, bleeding edges */}
            <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="4" result="noise" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="3.5"
              xChannelSelector="R"
              yChannelSelector="G"
              result="wobble"
            />
            <feGaussianBlur in="wobble" stdDeviation="0.55" result="soft" />
            {/* Mottled pigment: thin the wash where the fine noise is dark */}
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" seed="9" result="grain" />
            <feColorMatrix
              in="grain"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.9 0 0 0 0.45"
              result="grainAlpha"
            />
            <feComposite in="soft" in2="grainAlpha" operator="in" />
          </filter>
        </defs>

        {/* Soft shadow wash the glasses stand on */}
        <ellipse className="rsvp-cheers__ground" cx="100" cy="133" rx="56" ry="4" filter={`url(#${wash})`} />

        <g transform="translate(64.4 132)">
          <g className="rsvp-cheers__glass rsvp-cheers__glass--left">
            <Flute filter={`url(#${wash})`} />
          </g>
        </g>
        <g transform="translate(135.6 132)">
          <g className="rsvp-cheers__glass rsvp-cheers__glass--right">
            <g transform="scale(-1 1)">
              <Flute filter={`url(#${wash})`} />
            </g>
          </g>
        </g>

        <g transform="translate(100 22)">
          <g className="rsvp-cheers__sparkle" filter={`url(#${wash})`}>
            <path d="M0 -8 L0 -17 M-7 -5 L-13 -12 M7 -5 L13 -12 M-9 2 L-16 0 M9 2 L16 0" />
            <circle cx="-4" cy="-20" r="1.3" />
            <circle cx="5" cy="-21" r="1" />
            <circle cx="-15" cy="-6" r="0.9" />
            <circle cx="16" cy="-5" r="1.1" />
          </g>
        </g>
      </svg>
    </button>
  );
}

/** One flute drawn upright with its base at (0, 0), rim at y = -110. */
function Flute({ filter }: { filter: string }) {
  return (
    <g filter={filter}>
      {/* Glass: a pale sage-paper wash with a darker pooled edge */}
      <path
        className="rsvp-cheers__bowl"
        d="M-13 -110 C-14.5 -86 -10.5 -63 -3 -52 L3 -52 C10.5 -63 14.5 -86 13 -110 Z"
      />
      {/* Champagne, with a deeper second layer toward the bottom */}
      <path
        className="rsvp-cheers__wine"
        d="M-12.6 -93 C-12 -76 -8.6 -61 -2.6 -53.5 L2.6 -53.5 C8.6 -61 12 -76 12.6 -93 C6 -90.5 -6 -95 -12.6 -93 Z"
      />
      <path className="rsvp-cheers__wine-deep" d="M-9 -70 C-7 -62 -5 -57 -2.4 -54 L2.4 -54 C6 -58 8.5 -64 10 -72 C4 -69 -3 -72 -9 -70 Z" />
      <ellipse className="rsvp-cheers__rim" cx="0" cy="-110" rx="13" ry="2.2" />
      {/* Stem and foot */}
      <path className="rsvp-cheers__stem" d="M-2.2 -53 C-1.4 -40 -1.2 -20 -1.6 -5 L1.6 -5 C1.2 -20 1.4 -40 2.2 -53 Z" />
      <ellipse className="rsvp-cheers__foot" cx="0" cy="-3" rx="15" ry="3.4" />
      {/* Light catching the glass */}
      <path className="rsvp-cheers__shine" d="M-9.4 -104 C-9.8 -90 -8.2 -75 -4.8 -64" />
      {/* Bubbles, rising just after the clink */}
      <g className="rsvp-cheers__bubbles">
        <circle cx="-3" cy="-58" r="1.2" />
        <circle cx="2.5" cy="-62" r="0.9" />
        <circle cx="-1" cy="-66" r="1.4" />
        <circle cx="4" cy="-58" r="1" />
      </g>
    </g>
  );
}
