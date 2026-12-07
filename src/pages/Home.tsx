import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { BridgeDivider } from '../components/BridgeDivider';
import { FireworkBurst, Sparkle } from '../components/Fireworks';
import { HomeHeader } from '../components/HomeHeader';
import { LetterEnvelope, type LetterEnvelopeHandle } from '../components/LetterEnvelope';
import type { StackPhoto } from '../components/PhotoStack';
import {
  DEFAULT_WEEKEND_POLAROID_DATE,
  DEFAULT_WEEKEND_POLAROID_PUBLIC_ID,
  HEADLINE_STICKERS,
  HOME_GALLERY_PUBLIC_IDS,
} from '../config/homePhotos';
import { HOME_PATH } from '../config/nav';
import { WELCOME_DEFAULTS } from '../guests/shared';
import { useClickFireworks } from '../hooks/useClickFireworks';
import { useEnvelopeState } from '../hooks/useEnvelopeState';
import { useGuest } from '../hooks/useGuest';
import { resolveAsset } from '../utils/asset';
import { cloudinaryUrl } from '../utils/cloudinary';

const vineMask = { '--vine-mask': `url(${resolveAsset('/vine.svg')})` } as CSSProperties;

type Sticker = (typeof HEADLINE_STICKERS)[number];

/** A die-cut sticker: a cut-out photo with an ivory border round its outline. */
const stickerUrl = ({ publicId, before }: Sticker, w: number) =>
  cloudinaryUrl(publicId, {
    before,
    w,
    c: 'limit',
    then: [`e_outline:outer:${Math.round(w * 0.035)}:0,co_rgb:fbf8ef`],
  });
const stickerSrcSet = (sticker: Sticker, widths: number[]) =>
  widths.map((w) => `${stickerUrl(sticker, w)} ${w}w`).join(', ');

/**
 * Home, where guests land after signing in: a botanical green border around the screen, the
 * couple's names and the menu in its top band, a "We're getting married!" headline, and below it
 * a sealed envelope (a screen of its own) holding the guest's letter and polaroids. The logo between the names puts everything back in the envelope. (The previous photo-hero Home lives on as Home V2.)
 */
export default function Home() {
  const guest = useGuest();
  const envelopeRef = useRef<LetterEnvelopeHandle>(null);
  const homeRef = useRef<HTMLElement>(null);
  const introRef = useRef<HTMLElement>(null);
  useClickFireworks(homeRef, '.letter-home__frame');

  // The headline's height, for the CSS that lines the envelope's mask up with the paper's grain.
  useLayoutEffect(() => {
    const home = homeRef.current;
    const intro = introRef.current;
    if (!home || !intro) return;
    const update = () => home.style.setProperty('--intro-h', `${intro.offsetHeight}px`);
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(intro);
    return () => observer?.disconnect();
  }, []);
  const polaroids = guest?.polaroids;
  const envelopeState = useEnvelopeState(guest?.slug ?? '');

  const photos = useMemo<StackPhoto[]>(() => {
    const own = polaroids?.[0];
    const ordered = [
      { publicId: own?.publicId ?? DEFAULT_WEEKEND_POLAROID_PUBLIC_ID, dateText: own?.dateText ?? DEFAULT_WEEKEND_POLAROID_DATE },
      // With their own weekend polaroid, the guest also gets the default one in the pile.
      ...(own ? [{ publicId: DEFAULT_WEEKEND_POLAROID_PUBLIC_ID }] : []),
      ...HOME_GALLERY_PUBLIC_IDS.map((publicId) => ({ publicId })),
      ...(polaroids?.slice(1) ?? []).map(({ publicId, dateText }) => ({ publicId, dateText })),
    ];
    const seen = new Set<string>();
    return ordered
      .filter(({ publicId }) => !seen.has(publicId) && seen.add(publicId))
      .map((photo, index) => ({ ...photo, alt: index === 0 ? 'Emily and Arden' : '' }));
  }, [polaroids]);

  return (
    <main ref={homeRef} className="letter-home">
      <div className="letter-home__frame" aria-hidden="true">
        <span className="letter-home__vine letter-home__vine--bottom" style={vineMask} />
        <span className="letter-home__vine letter-home__vine--left" style={vineMask} />
        <span className="letter-home__vine letter-home__vine--right" style={vineMask} />
      </div>
      <div className="letter-home__header">
        {/* The names and menu sit in the top band. Here the logo reseals the envelope (and goes
            back up to it) rather than going to Home. */}
        <HomeHeader
          variant="masthead"
          activePath={HOME_PATH}
          onLogoClick={() => envelopeRef.current?.close()}
        />
      </div>
      {/* Above the envelope's screen, so Home scrolls: the guest reads this, then scrolls (or
          taps) down to the sealed envelope. Scrolling to the very bottom opens it. */}
      <header ref={introRef} className="letter-home__intro">
        <div className="letter-home__headline-wrap">
          {/* Fireworks in the blank corners the tilt leaves, bursting now and then. */}
          <FireworkBurst className="letter-home__firework letter-home__firework--1" />
          <FireworkBurst className="letter-home__firework letter-home__firework--2" />
          <FireworkBurst className="letter-home__firework letter-home__firework--3" />
          <FireworkBurst className="letter-home__firework letter-home__firework--4" />
          {/* Emily and Arden above "We're"; the two of them as children below "married!". */}
          {HEADLINE_STICKERS.map((sticker, index) => (
            <img
              key={sticker.publicId}
              className={`letter-home__sticker letter-home__sticker--${index + 1}`}
              src={stickerUrl(sticker, index ? 480 : 360)}
              srcSet={stickerSrcSet(sticker, index ? [240, 360, 480, 720] : [160, 240, 360, 480])}
              sizes={index ? '(min-width: 640px) 13rem, 6.5rem' : '(min-width: 640px) 9rem, 4.5rem'}
              alt={sticker.alt}
              draggable={false}
            />
          ))}
          <Sparkle className="letter-home__sparkle letter-home__sparkle--1" />
          <Sparkle className="letter-home__sparkle letter-home__sparkle--2" />
          <Sparkle className="letter-home__sparkle letter-home__sparkle--3" />
          <h2 className="letter-home__headline">We’re getting married!</h2>
        </div>
        <p className="letter-home__subline">
          <Sparkle className="letter-home__subline-sparkle" />
          San Francisco, May 2027
          <Sparkle className="letter-home__subline-sparkle" />
        </p>
        <BridgeDivider className="letter-home__divider" />
        {envelopeState === 'open' && (
          <button
            type="button"
            className="letter-home__reseal"
            onClick={() => envelopeRef.current?.close()}
          >
            Reseal the envelope
          </button>
        )}
      </header>
      <LetterEnvelope
        ref={envelopeRef}
        greeting={guest?.welcomeGreetingText ?? WELCOME_DEFAULTS.greeting}
        body={guest?.welcomeBodyText ?? WELCOME_DEFAULTS.body}
        signature={guest?.welcomeSignatureText ?? WELCOME_DEFAULTS.signature}
        photos={photos}
        recipient={guest?.slug ?? ''}
        // A different guest gets their own envelope, sealed.
        key={guest?.slug ?? ''}
      />
      {/*
        Home's further sections go here, below the envelope's screen. The page scrolls once they
        add up to more than that screen, passing under the fixed frame like paper under a mat.
      */}
      <div className="letter-home__sections"></div>
    </main>
  );
}
