import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { HomeHeader } from '../components/HomeHeader';
import { LetterEnvelope, type LetterEnvelopeHandle } from '../components/LetterEnvelope';
import type { StackPhoto } from '../components/PhotoStack';
import {
  DEFAULT_WEEKEND_POLAROID_DATE,
  DEFAULT_WEEKEND_POLAROID_PUBLIC_ID,
  HOME_GALLERY_PUBLIC_IDS,
} from '../config/homePhotos';
import { HOME_PATH } from '../config/nav';
import { WELCOME_DEFAULTS } from '../guests/shared';
import { HeadlineTitle, PoppyDateline, HeadlineFrame } from '../components/Headline';
import { useClickPetals } from '../hooks/useClickPetals';
import { useGuest } from '../hooks/useGuest';
import { resolveAsset } from '../utils/asset';

const vineMask = { '--vine-mask': `url(${resolveAsset('/vine.svg')})` } as CSSProperties;

/**
 * Home, where guests land after signing in: a green border around the screen, the
 * couple's names and the menu in its top band, a "We're getting married!" headline, and below it
 * a sealed envelope (a screen of its own) holding the guest's letter and polaroids. The logo between the names puts everything back in the envelope. (The previous photo-hero Home lives on as Home V2.)
 */
export default function Home() {
  const guest = useGuest();
  const envelopeRef = useRef<LetterEnvelopeHandle>(null);
  const homeRef = useRef<HTMLElement>(null);
  const introRef = useRef<HTMLElement>(null);
  useClickPetals(homeRef, '.letter-home__frame');

  // The headline frame and poppy dateline draw themselves in once Home is actually on screen: after
  // sign-in, not until the hand-off layer over it (signInHandoff) has gone.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      if (document.querySelector('.signin-handoff')) frame = requestAnimationFrame(check);
      else setDrawn(true);
    };
    check();
    return () => cancelAnimationFrame(frame);
  }, []);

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
    // Over the painting, a long letter is clipped at the envelope's edge rather than hidden by a
    // strip of paper (data-tuck-clip).
    <main ref={homeRef} className="letter-home" data-tuck-clip="">
      {/* The watercolour redwoods along the bottom of the window. */}
      <div className="letter-home__bg" aria-hidden="true" />
      <div className="letter-home__frame" aria-hidden="true">
        <span className="letter-home__vine letter-home__vine--bottom" style={vineMask} />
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
      {/* Above the envelope's screen. Sealed, the page doesn't scroll: a tap, swipe or wheel opens
          the envelope, and the headline goes up out of view as it does. Open, the page starts at
          the spread (LetterEnvelope); pulling down at its top reseals it. */}
      <header ref={introRef} className="letter-home__intro" data-drawn={drawn ? '' : undefined}>
        {/* In the envelope's stationery voice: engraved small caps over script, in sage ink, in a
            light frame of curled corners; then, below the frame, the place and date between two fine
            rules ending in California poppies. */}
        <HeadlineFrame>
          <HeadlineTitle />
        </HeadlineFrame>
        <PoppyDateline className="letter-home__dateline" />
      </header>
      <LetterEnvelope
        ref={envelopeRef}
        greeting={guest?.welcomeGreetingText ?? WELCOME_DEFAULTS.greeting}
        body={guest?.welcomeBodyText ?? WELCOME_DEFAULTS.body}
        signature={guest?.welcomeSignatureText ?? WELCOME_DEFAULTS.signature}
        photos={photos}
        recipient={guest?.slug ?? ''}
        guestName={guest ? `${guest.first} ${guest.last}` : ''}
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
